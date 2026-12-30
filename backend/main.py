"""Shared authenticated FastAPI integration. Run with uvicorn backend.main:app --factory."""
import os, sys, secrets, time
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo
from io import BytesIO
from contextlib import contextmanager
from typing import Literal
from fastapi import FastAPI, HTTPException, Depends, Response, Query, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from jwt import InvalidTokenError
from . import schemas as S
from .security import claims, token, verify_password, hash_password
from .postgres_store import PostgresStore
from .migrate import departments
from .seed import seed

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "modules/payroll-cloud"), str(ROOT / "modules/genai-analytics/backend")]
from payroll.calculator import calculate_payroll
from analytics.aggregate_service import calculate_analytics

IST = ZoneInfo("Asia/Kolkata")
HOLIDAYS = {"01-01":"New Year's Day","01-26":"Republic Day","05-01":"Labour Day","08-15":"Independence Day",
            "10-02":"Gandhi Jayanti","11-01":"Karnataka Rajyotsava","12-25":"Christmas Day"}
BUDGETS = {"Casual":12,"Sick":8,"Earned":15}
def fail(status, detail): raise HTTPException(status, detail)
def today(): return datetime.now(IST).date().isoformat()
def uid(prefix): return prefix + secrets.token_hex(12)
def team(p): return p["role"] in ("HR","Admin")
def require_team(p):
    if not team(p): fail(403,"HR or Admin access required")
def find(rows, identifier, key="id"):
    row = next((r for r in rows if r[key] == identifier),None)
    if row is None: fail(404,"Record not found")
    return row
def workday(day):
    return date.fromisoformat(day).weekday() < 5 and day[5:] not in HOLIDAYS
def days(start,end):
    a,b = date.fromisoformat(start),date.fromisoformat(end)
    return [(a+timedelta(days=i)).isoformat() for i in range((b-a).days+1) if workday((a+timedelta(days=i)).isoformat())]
def audit(d,p,action,entity,identifier):
    d["audit"].append({"id":uid("A-"),"actor_id":p["id"],"action":action,"entity_type":entity,
                       "entity_id":identifier,"timestamp":datetime.now(timezone.utc).isoformat()})
def scoped(d,p):
    return {"people":d["people"] if team(p) else [p],
            "shifts":[r for r in d["shifts"] if team(p) or r["person"]==p["id"]],
            "requests":[r for r in d["requests"] if team(p) or r["person"]==p["id"]],
            "slips":[r for r in d["slips"] if team(p) or (r["person"]==p["id"] and r["status"]=="Approved")]}
def page(rows,page,pageSize):
    return {"items":rows[(page-1)*pageSize:page*pageSize],"total":len(rows),"page":page,"pageSize":pageSize}
def amount_fields(s):
    amounts = calculate_payroll(s["basic"],Decimal(str(s["housing"]))+Decimal(str(s["allowance"])),
                                Decimal(str(s["pension"]))+Decimal(str(s["tax"])))
    return {"gross":float(amounts["gross_salary"]),"net":float(amounts["net_salary"])}
def analytics(d,day):
    active = {p["id"]:p for p in d["people"] if p["active"]}
    shifts = [r for r in d["shifts"] if r["date"]==day and r["person"] in active]
    present = sum(r["state"] in ("closed","ongoing") for r in shifts)
    return calculate_analytics({"total_employees":len(active),"present_employees":present,
        "absent_employees":sum(r["state"]=="absent" for r in shifts),"on_leave":sum(r["state"]=="leave" for r in shifts),
        "attendance_percentage":round(100*present/len(shifts),2) if shifts else None,
        "department_distribution":dict(Counter(p["dept"] for p in active.values())),
        "leave_distribution":dict(Counter(r["kind"] for r in d["requests"] if r["status"]=="Approved" and r["kind"]!="Correction"))}) | {"date":day,"unobserved":len(active)-len(shifts),"attendance_percentage":round(100*present/len(shifts),2) if shifts else None}
def create_app(store=None, secret=None, demo_password=None):
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
    secret = secret or os.environ.get("WORKFORCE_JWT_SECRET")
    if not secret or len(secret)<32: raise RuntimeError("Set WORKFORCE_JWT_SECRET (at least 32 characters)")
    if store is None:
        store=PostgresStore(os.environ.get("DATABASE_URL"))
    demo_password=demo_password or os.environ.get("WORKFORCE_SEED_PASSWORD")
    with store.transaction(True) as d:
        departments(d)
        if demo_password and not d["people"]: seed(d,demo_password)
    app=FastAPI(title="WorkForce AI shared backend",version="0.1.0")
    from fastapi.responses import JSONResponse
    import psycopg
    @app.exception_handler(psycopg.Error)
    async def database_error(request,exc):
        status=409 if isinstance(exc,psycopg.IntegrityError) else 503
        return JSONResponse(status_code=status,content={"detail":"Conflicting record" if status==409 else "Database temporarily unavailable"})
    app.add_middleware(CORSMiddleware,allow_origins=os.environ.get("WORKFORCE_CORS_ORIGINS","http://localhost:5173,http://127.0.0.1:5173").split(","),
                       allow_methods=["GET","POST","PATCH"],allow_headers=["Authorization","Content-Type"])
    from .rate_limit import RateLimiter
    limiter=RateLimiter(store)
    bearer=HTTPBearer(auto_error=False)
    dummy=hash_password(secrets.token_hex(16))
    def auth(c: HTTPAuthorizationCredentials | None=Depends(bearer)):
        if not c: fail(401,"Sign in required")
        try: return claims(secret,c.credentials)
        except InvalidTokenError: fail(401,"Invalid or expired session")
    @contextmanager
    def access(c,write=False):
        with store.transaction(write) as d:
            u=next((x for x in d["users"] if x["id"]==c["sub"] and x["active"]),None)
            session=next((x for x in d["sessions"] if x["id"]==c["jti"] and x["user"]==c["sub"] and x["expires"]>time.time()),None)
            p=next((x for x in d["people"] if u and x["id"]==u["employee_id"] and x["active"]),None)
            if not (u and session and p): fail(401,"Session no longer active")
            yield d,p
    @app.get("/api/health")
    def health():
        with store.transaction() as d: return {"status":"ok","mode":"academic-demo","database":"postgresql" if isinstance(store,PostgresStore) else "isolated-test","seeded":bool(d["people"])}
    @app.post("/api/auth/login")
    def login(body:S.Login,request:Request):
        limiter.check("login:"+(request.client.host if request.client else "unknown"),60,300)
        with store.transaction(True) as d:
            u=next((x for x in d["users"] if x["email"].lower()==body.email.lower() and x["active"]),None)
            valid=verify_password(body.password,u["password_hash"] if u else dummy)
            if not valid or not u: fail(401,"Invalid credentials")
            p=find(d["people"],u["employee_id"])
            if not p["active"]: fail(401,"Invalid credentials")
            audit(d,p,"login","session",u["id"])
            sid=uid("S-"); now=int(time.time())
            d["sessions"]=[s for s in d["sessions"] if s["expires"]>now]
            d["sessions"].append({"id":sid,"user":u["id"],"expires":now+3600})
            return {"access_token":token(secret,u["id"],sid),"token_type":"bearer","user":p}
    @app.get("/api/auth/me")
    def me(c=Depends(auth)):
        with access(c) as (_,p): return p
    @app.post("/api/auth/logout",status_code=204)
    def logout(c=Depends(auth)):
        with access(c,True) as (d,p):
            d["sessions"]=[s for s in d["sessions"] if s["id"]!=c["jti"]]
        return Response(status_code=204)
    @app.get("/api/workspace")
    def workspace(c=Depends(auth)):
        with access(c) as (d,p): return scoped(d,p)
    @app.get("/api/employees")
    def employees(pageNumber:int=Query(1,alias="page",ge=1),pageSize:int=Query(50,ge=1,le=100),c=Depends(auth)):
        with access(c) as (d,p):
            require_team(p); return page(d["people"],pageNumber,pageSize)
    @app.get("/api/employees/{id}")
    def employee(id:str,c=Depends(auth)):
        with access(c) as (d,p):
            if not team(p) and p["id"]!=id: fail(403,"Access denied")
            return find(d["people"],id)
    @app.post("/api/employees",status_code=201)
    def create_employee(body:S.Employee,c=Depends(auth)):
        with access(c,True) as (d,p):
            require_team(p); row=body.model_dump(mode="json"); row["email"]=row["email"].lower()
            if not any(x["name"]==row["dept"] and x["active"] for x in d["departments"]): fail(422,"Choose an active department")
            if row["joined"]>today(): fail(422,"Joining date is in the future")
            if any(x["email"].lower()==row["email"] for x in d["people"]): fail(409,"Email already exists")
            row.update(id=uid("WF-"),role="Employee",active=True); d["people"].append(row)
            audit(d,p,"create","employee",row["id"]); return row
    @app.patch("/api/employees/{id}")
    def update_employee(id:str,body:S.EmployeePatch,c=Depends(auth)):
        with access(c,True) as (d,p):
            require_team(p); row=find(d["people"],id); changes=body.model_dump(mode="json"); changes["email"]=changes["email"].lower()
            if row["role"]!="Employee" and p["role"]!="Admin": fail(403,"Admin required for privileged accounts")
            if not changes["active"] and (row["role"]!="Employee" or row["id"]==p["id"]): fail(403,"Cannot archive privileged or own account")
            if not any(x["name"]==changes["dept"] and x["active"] for x in d["departments"]): fail(422,"Choose an active department")
            if changes["joined"]>today(): fail(422,"Joining date is in the future")
            if any(x["id"]!=id and x["email"].lower()==changes["email"] for x in d["people"]): fail(409,"Email already exists")
            if any(u["employee_id"]==id for u in d["users"]) and changes["email"]!=row["email"]: fail(409,"Login email requires separate account migration")
            row.update(changes); audit(d,p,"update","employee",id); return row
    @app.get("/api/attendance")
    def attendance(pageNumber:int=Query(1,alias="page",ge=1),pageSize:int=Query(50,ge=1,le=100),c=Depends(auth)):
        with access(c) as (d,p): return page(scoped(d,p)["shifts"],pageNumber,pageSize)
    def punch(action,c):
        with access(c,True) as (d,p):
            now=datetime.now(IST); day=now.date().isoformat(); clock=now.strftime("%H:%M:%S")
            if any(r["person"]==p["id"] and r["kind"]!="Correction" and r["status"]=="Approved" and r["from"]<=day<=r["to"] and workday(day) for r in d["requests"]): fail(409,"Approved leave today")
            row=next((r for r in d["shifts"] if r["person"]==p["id"] and r["date"]==day),None)
            if action=="in":
                if row: fail(409,"Attendance already exists")
                row={"record_id":uid("R-"),"person":p["id"],"date":day,"state":"ongoing","start":clock[:5],"end":None,"working_hours":None,"started_at":now.isoformat()}; d["shifts"].append(row)
            else:
                if not row or row["state"]!="ongoing" or not row.get("started_at"): fail(409,"No ongoing shift")
                start=datetime.fromisoformat(row["started_at"])
                if clock[:5]<=row["start"]: fail(409,"Check out after the next minute")
                row.update(state="closed",end=clock[:5],working_hours=round((now-start).total_seconds()/3600,2),ended_at=now.isoformat())
            audit(d,p,"check_"+action,"attendance",row["record_id"]); return row
    @app.post("/api/attendance/check-in")
    def check_in(c=Depends(auth)): return punch("in",c)
    @app.post("/api/attendance/check-out")
    def check_out(c=Depends(auth)): return punch("out",c)
    @app.get("/api/leaves")
    def leaves(pageNumber:int=Query(1,alias="page",ge=1),pageSize:int=Query(50,ge=1,le=100),c=Depends(auth)):
        with access(c) as (d,p): return page(scoped(d,p)["requests"],pageNumber,pageSize)
    @app.post("/api/leaves",status_code=201)
    def request_leave(body:S.RequestCreate,c=Depends(auth)):
        with access(c,True) as (d,p):
            r=body.model_dump(mode="json",by_alias=True,exclude_none=True); a,b=r["from"],r["to"]; kind=r["kind"]
            if a>b or (date.fromisoformat(b)-date.fromisoformat(a)).days>366: fail(422,"Choose a valid date range of up to one year")
            existing=[x for x in d["requests"] if x["person"]==p["id"] and x["status"] in ("Pending","Approved")]
            overlapping=[x for x in existing if x["from"]<=b and x["to"]>=a]
            worked=[x for x in d["shifts"] if x["person"]==p["id"] and a<=x["date"]<=b and x["state"] in ("closed","ongoing")]
            if kind=="Correction":
                if a!=b or a>=today() or not worked or not r.get("start") or not r.get("end") or r["start"]>=r["end"]: fail(422,"Invalid attendance correction")
                if any(x["kind"]=="Correction" and x["status"]=="Pending" or x["kind"]!="Correction" and x["status"]=="Approved" for x in overlapping): fail(409,"Conflicting request")
            else:
                if a<today() or not days(a,b) or "start" in r or "end" in r: fail(422,"Invalid leave period")
                if worked or any(x["kind"]!="Correction" for x in overlapping): fail(409,"Overlapping attendance or leave")
                requested=days(a,b)
                for year in {day[:4] for day in requested}:
                    used=sum(sum(day.startswith(year) for day in days(x["from"],x["to"])) for x in existing if x["kind"]==kind)
                    if used+sum(day.startswith(year) for day in requested)>BUDGETS[kind]: fail(409,"Insufficient leave balance")
            r.update(id=uid("LV-"),person=p["id"],status="Pending"); d["requests"].append(r)
            audit(d,p,"submit","leave",r["id"]); return r
    @app.patch("/api/leaves/{id}/status")
    def decide_leave(id:str,body:S.Decision,c=Depends(auth)):
        with access(c,True) as (d,p):
            r=find(d["requests"],id); status=body.status
            if status=="Cancelled" and r["person"]!=p["id"] or status!="Cancelled" and (not team(p) or r["person"]==p["id"]): fail(403,"Decision not authorized")
            if r["status"]!="Pending": fail(409,"Request no longer pending")
            if status=="Approved":
                shifts=[s for s in d["shifts"] if s["person"]==r["person"] and r["from"]<=s["date"]<=r["to"]]
                if r["kind"]=="Correction":
                    s=next((s for s in shifts if s["state"] in ("closed","ongoing")),None)
                    if not s: fail(409,"Attendance no longer exists")
                    hrs=(datetime.strptime(r["end"],"%H:%M")-datetime.strptime(r["start"],"%H:%M")).total_seconds()/3600
                    s.update(state="closed",start=r["start"],end=r["end"],working_hours=round(hrs,2)); s.pop("started_at",None); s.pop("ended_at",None)
                else:
                    if any(s["state"] in ("closed","ongoing") for s in shifts): fail(409,"Attendance exists during leave")
                    for day in days(r["from"],r["to"]):
                        s=next((s for s in shifts if s["date"]==day),None)
                        if s is None:
                            s={"record_id":uid("R-"),"person":r["person"],"date":day}
                            d["shifts"].append(s)
                        s.update(state="leave",start=None,end=None,working_hours=None)
            r["status"]=status; audit(d,p,status.lower(),"leave",id); return r
    @app.get("/api/holidays")
    def holidays(c=Depends(auth)):
        with access(c):
            year=int(today()[:4]); return [{"date":f"{y}-{day}","name":name} for y in (year,year+1) for day,name in HOLIDAYS.items()]
    @app.get("/api/payroll")
    def payroll(pageNumber:int=Query(1,alias="page",ge=1),pageSize:int=Query(50,ge=1,le=100),c=Depends(auth)):
        with access(c) as (d,p): return page(scoped(d,p)["slips"],pageNumber,pageSize)
    @app.get("/api/payroll/me")
    def my_payroll(pageNumber:int=Query(1,alias="page",ge=1),pageSize:int=Query(50,ge=1,le=100),c=Depends(auth)):
        with access(c) as (d,p): return page([s for s in d["slips"] if s["person"]==p["id"] and s["status"]=="Approved"],pageNumber,pageSize)
    @app.post("/api/payroll",status_code=201)
    def generate_payroll(body:S.PayrollCreate,c=Depends(auth)):
        with access(c,True) as (d,p):
            require_team(p); employee=find(d["people"],body.person)
            if not employee["active"] or body.month>today()[:7] or employee["joined"][:7]>body.month: fail(422,"Invalid payroll month or employee")
            if any(s["person"]==body.person and s["month"]==body.month for s in d["slips"]): fail(409,"Payroll already exists")
            row=body.model_dump(mode="json"); row.update({k:float(row[k]) for k in ("basic","housing","allowance","pension","tax")})
            try: row.update(amount_fields(row))
            except ValueError: fail(422,"Invalid salary or deductions")
            row.update(id=uid("P-"),status="Draft",issuedTo={k:employee[k] for k in ("name","dept","title")})
            d["slips"].append(row); audit(d,p,"generate","payroll",row["id"]); return row
    @app.patch("/api/payroll/{id}/status")
    def review_payroll(id:str,body:S.Review,c=Depends(auth)):
        with access(c,True) as (d,p):
            require_team(p); s=find(d["slips"],id)
            if s["person"]==p["id"] or body.status=="Approved" and p["role"]!="Admin": fail(403,"Payroll decision not authorized")
            if (s["status"],body.status) not in (("Draft","Reviewed"),("Reviewed","Approved")): fail(409,"Invalid payroll transition")
            if not s.get("issuedTo") or amount_fields(s)!={"gross":s["gross"],"net":s["net"]}: fail(409,"Statement does not reconcile")
            s["status"]=body.status; audit(d,p,body.status.lower(),"payroll",id); return s
    @app.get("/api/payroll/{id}/payslip")
    def payslip(id:str,c=Depends(auth)):
        with access(c) as (d,p):
            s=find(d["slips"],id)
            if not team(p) and s["person"]!=p["id"]: fail(403,"Access denied")
            if s["status"]!="Approved": fail(409,"Statement not approved")
            from reportlab.pdfgen import canvas
            output=BytesIO(); pdf=canvas.Canvas(output); pdf.setFont("Helvetica",14)
            lines=["WorkForce AI - Fictional Payslip",s["month"],s["issuedTo"]["name"],s["person"]]+[f"{k.title()}: INR {s[k]:,.2f}" for k in ("basic","housing","allowance","gross","pension","tax","net")]+["Academic demonstration, not proof of income."]
            for i,line in enumerate(lines): pdf.drawString(55,780-i*32,str(line))
            pdf.save(); return Response(output.getvalue(),media_type="application/pdf",headers={"Content-Disposition": "attachment; filename=payslip.pdf"})
    @app.get("/api/analytics/summary")
    def summary(day:date|None=None,c=Depends(auth)):
        with access(c) as (d,p): require_team(p); return analytics(d,day.isoformat() if day else today())
    @app.post("/api/ml/forecast")
    def forecast(body:S.Forecast,c=Depends(auth)):
        with access(c) as (d,p):
            require_team(p); ids={x["id"] for x in d["people"] if x["dept"]==body.dept}
            last=date.fromisoformat(body.month+"-01")
            if body.month>=today()[:7]: fail(422,"Choose a completed month")
            months=[]
            for _ in range(3): months.insert(0,last.strftime("%Y-%m")); last=(last-timedelta(days=1)).replace(day=1)
            history=[]
            for m in months:
                pay=[s for s in d["slips"] if s["person"] in ids and s["month"]==m and s["status"]=="Approved"]
                att=[s for s in d["shifts"] if s["person"] in ids and s["date"][:7]==m]
                if not pay or not att: fail(409,"Three complete approved historical months required")
                history.append({"month":m,"net":sum(s["net"] for s in pay),"employee_count":len(pay),"attendance_rate":sum(s["state"] in ("closed","ongoing") for s in att)/len(att)})
        from ml.services import forecast_payroll
        from ml.src.inference import ModelError
        try: return forecast_payroll({"dept":body.dept,"history":history})
        except ValueError: fail(422,"Invalid model inputs")
        except ModelError: fail(503,"Trained model unavailable")
    @app.post("/api/ml/validate-record")
    def validate_record(body:S.Record,c=Depends(auth)):
        with access(c) as (d,p):
            require_team(p); s=find(d["shifts"],body.record_id,"record_id")
            payload={k:s[k] for k in ("record_id","date","state","start","end","working_hours")}
            payload["duplicate"]=sum(r["person"]==s["person"] and r["date"]==s["date"] for r in d["shifts"])>1
        from ml.services import validate_attendance_record
        from ml.src.inference import ModelError
        try: return validate_attendance_record(payload)
        except ValueError: fail(422,"Invalid model inputs")
        except ModelError: fail(503,"Trained model unavailable")
    def ai_enabled():
        if os.environ.get("WORKFORCE_AI_ENABLED")!="1": fail(503,"AI service not configured")
        try:
            from llm_client import provider_settings
            provider_settings()
        except (RuntimeError, ImportError):
            fail(503,"AI service not configured")
    @app.post("/api/ai/chat")
    async def chat(body:S.Question,c=Depends(auth)):
        with access(c) as (_,p): limiter.check("ai:"+p["id"],6,60)
        ai_enabled()
        try:
            from services.chatbot_service import chat_with_employee
            return {"response":await chat_with_employee(body.question,"Fictional demo HR policies: Casual 12, Sick 8, Earned 15 days; HR reviews requests. No employee records provided.")}
        except Exception: fail(503,"AI service unavailable")
    @app.post("/api/ai/report")
    async def report(c=Depends(auth)):
        with access(c) as (d,p): require_team(p); limiter.check("ai:"+p["id"],6,60); data=analytics(d,today())
        ai_enabled()
        try:
            from services.report_service import generate_hr_report
            result=await generate_hr_report(data)
            with access(c,True) as (d,p):
                row={"id":uid("REP-"),"created_by":p["id"],"created_at":datetime.now(timezone.utc).isoformat(),"kind":"attendance","body":result}
                d["reports"].append(row);audit(d,p,"generate","report",row["id"])
            return {"report":result}
        except Exception: fail(503,"AI service unavailable")
    @app.post("/api/ai/draft")
    async def draft(body:S.Draft,c=Depends(auth)):
        with access(c) as (_,p): require_team(p); limiter.check("ai:"+p["id"],6,60)
        ai_enabled()
        try:
            from services.content_service import generate_hr_content
            return {"draft":await generate_hr_content(body.content_type,body.instructions)}
        except Exception: fail(503,"AI service unavailable")
    from .extensions import register
    register(app,store,access,auth,require_team,audit,amount_fields,limiter)
    return app

def app(): return create_app()
