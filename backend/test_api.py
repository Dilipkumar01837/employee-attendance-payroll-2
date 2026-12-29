"""Integration tests with real persisted fictional records; no external services."""
import os, tempfile, unittest
from datetime import date, datetime, timedelta
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import create_app, IST, workday
from backend.store import SQLiteStore

class IntegrationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory()
        cls.store=SQLiteStore(cls.temp.name+"/state.sqlite")
        cls.secret="test-secret-for-local-fixtures-not-production"
        cls.password="test-demo-password-42"
        cls.client=TestClient(create_app(cls.store,cls.secret,cls.password))
    @classmethod
    def tearDownClass(cls): cls.temp.cleanup()
    def login(self,role):
        r=self.client.post("/api/auth/login",json={"email":role+"@example.test","password":self.password})
        self.assertEqual(r.status_code,200,r.text)
        return {"Authorization":"Bearer "+r.json()["access_token"]},r.json()["user"]
    def test_01_login_scope_logout(self):
        self.assertEqual(self.client.get("/api/workspace").status_code,401)
        self.assertEqual(self.client.post("/api/auth/login",json={"email":"employee@example.test","password":"wrong"}).status_code,401)
        e,user=self.login("employee"); h,hr=self.login("hr")
        data=self.client.get("/api/workspace",headers=e).json()
        self.assertEqual(data["people"],[user])
        for k in ("shifts","requests","slips"): self.assertTrue(all(x["person"]==user["id"] for x in data[k]))
        self.assertTrue(all(s["status"]=="Approved" for s in data["slips"]))
        self.assertEqual(self.client.get("/api/employees",headers=e).status_code,403)
        self.assertEqual(self.client.get("/api/employees/"+hr["id"],headers=e).status_code,403)
        self.assertEqual(self.client.get("/api/analytics/summary",headers=e).status_code,403)
        self.assertEqual(self.client.post("/api/auth/logout",headers=e).status_code,204)
        self.assertEqual(self.client.get("/api/auth/me",headers=e).status_code,401)
    def test_02_employee_create_update(self):
        e,_=self.login("employee"); h,_=self.login("hr")
        body={"name":"Test Person","email":"test-person@example.test","dept":"Design","title":"Designer","joined":date.today().isoformat()}
        self.assertEqual(self.client.post("/api/employees",headers=e,json=body).status_code,403)
        self.assertEqual(self.client.post("/api/employees",headers=h,json=body|{"role":"Admin"}).status_code,422)
        r=self.client.post("/api/employees",headers=h,json=body);self.assertEqual(r.status_code,201,r.text)
        self.assertEqual(self.client.post("/api/employees",headers=h,json=body).status_code,409)
        id=r.json()["id"]
        self.assertEqual(self.client.patch("/api/employees/"+id,headers=h,json=body|{"active":False}).status_code,200)
    def test_03_punch_duplicate_and_checkout(self):
        e,user=self.login("employee")
        r=self.client.post("/api/attendance/check-in",headers=e);self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(self.client.post("/api/attendance/check-in",headers=e).status_code,409)
        with self.store.transaction(True) as d:
            shift=next(s for s in d["shifts"] if s["record_id"]==r.json()["record_id"])
            start=datetime.now(IST)-timedelta(minutes=2)
            # If test just crossed midnight, use controlled same-day clock instead.
            if start.date()!=datetime.now(IST).date(): self.skipTest("Run away from IST midnight")
            shift.update(start=start.strftime("%H:%M"),started_at=start.isoformat())
        r=self.client.post("/api/attendance/check-out",headers=e);self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(r.json()["state"],"closed")
        self.assertEqual(self.client.post("/api/attendance/check-out",headers=e).status_code,409)
    def test_04_leave_and_correction(self):
        e,user=self.login("employee");h,_=self.login("hr")
        day=(datetime.now(IST).date()+timedelta(days=1))
        while not workday(day.isoformat()): day+=timedelta(days=1)
        body={"kind":"Casual","from":day.isoformat(),"to":day.isoformat(),"reason":"Fictional request"}
        r=self.client.post("/api/leaves",headers=e,json=body);self.assertEqual(r.status_code,201,r.text)
        self.assertEqual(self.client.post("/api/leaves",headers=e,json=body).status_code,409)
        path="/api/leaves/"+r.json()["id"]+"/status"
        self.assertEqual(self.client.patch(path,headers=e,json={"status":"Approved"}).status_code,403)
        self.assertEqual(self.client.patch(path,headers=h,json={"status":"Approved"}).status_code,200)
        attendance=self.client.get("/api/workspace",headers=e).json()["shifts"]
        leave_day=[s for s in attendance if s["date"]==day.isoformat()]
        self.assertEqual(len(leave_day),1)
        self.assertEqual(leave_day[0]["state"],"leave")
        summary=self.client.get("/api/analytics/summary",headers=h,params={"day":day.isoformat()}).json()
        self.assertEqual(summary["on_leave"],1)
        self.assertEqual(self.client.patch(path,headers=h,json={"status":"Rejected"}).status_code,409)
        own=self.client.get("/api/workspace",headers=e).json()
        old=next(s for s in own["shifts"] if s["state"]=="closed" and s["date"]<datetime.now(IST).date().isoformat())
        r=self.client.post("/api/leaves",headers=e,json={"kind":"Correction","from":old["date"],"to":old["date"],"reason":"Corrected clock","start":"09:00","end":"18:00"})
        self.assertEqual(r.status_code,201,r.text)
        self.assertEqual(self.client.patch("/api/leaves/"+r.json()["id"]+"/status",headers=h,json={"status":"Approved"}).status_code,200)
        new=next(s for s in self.client.get("/api/workspace",headers=e).json()["shifts"] if s["record_id"]==old["record_id"])
        self.assertEqual(new["working_hours"],9)
    def test_05_payroll_and_pdf(self):
        e,user=self.login("employee");h,hr=self.login("hr");a,admin=self.login("admin")
        body={"person":user["id"],"month":datetime.now(IST).strftime("%Y-%m"),"basic":"25000","housing":"5000","allowance":"0","pension":"2000","tax":"0"}
        self.assertEqual(self.client.post("/api/payroll",headers=e,json=body).status_code,403)
        r=self.client.post("/api/payroll",headers=h,json=body);self.assertEqual(r.status_code,201,r.text)
        self.assertEqual(r.json()["net"],28000);id=r.json()["id"];path="/api/payroll/"+id
        self.assertEqual(self.client.get(path+"/payslip",headers=e).status_code,409)
        self.assertEqual(self.client.post("/api/payroll",headers=h,json=body).status_code,409)
        self.assertEqual(self.client.patch(path+"/status",headers=h,json={"status":"Approved"}).status_code,403)
        self.assertEqual(self.client.patch(path+"/status",headers=h,json={"status":"Reviewed"}).status_code,200)
        self.assertEqual(self.client.patch(path+"/status",headers=a,json={"status":"Approved"}).status_code,200)
        pdf=self.client.get(path+"/payslip",headers=e);self.assertEqual(pdf.status_code,200);self.assertTrue(pdf.content.startswith(b"%PDF"))
        hrrows=self.client.get("/api/payroll/me",headers=h).json()["items"];self.assertTrue(all(s["person"]==hr["id"] for s in hrrows))
        other=next(s for s in self.client.get("/api/workspace",headers=h).json()["slips"] if s["person"]!=user["id"] and s["status"]=="Approved")
        self.assertEqual(self.client.get("/api/payroll/"+other["id"]+"/payslip",headers=e).status_code,403)
    def test_06_analytics_ml_and_ai_access(self):
        e,_=self.login("employee"); h,_=self.login("hr")
        summary=self.client.get("/api/analytics/summary",headers=h);self.assertEqual(summary.status_code,200,summary.text)
        self.assertEqual(self.client.post("/api/ai/report",headers=e).status_code,403)
        with patch.dict(os.environ,{"WORKFORCE_AI_ENABLED":"0"}):
            self.assertEqual(self.client.post("/api/ai/chat",headers=e,json={"question":"What is casual leave?"}).status_code,503)
            self.assertEqual(self.client.post("/api/ai/report",headers=h).status_code,503)
        record=self.client.get("/api/attendance",headers=h).json()["items"][0]
        self.assertEqual(self.client.post("/api/ml/validate-record",headers=e,json={"record_id":record["record_id"]}).status_code,403)
        with tempfile.TemporaryDirectory() as td,patch.dict(os.environ,{"WORKFORCE_MODEL_DIR":td}):
            self.assertEqual(self.client.post("/api/ml/validate-record",headers=h,json={"record_id":record["record_id"]}).status_code,503)
        # If trained artifacts are available, run both actual service predictions.
        if Path("ml/models/model_metadata.json").exists():
            r=self.client.post("/api/ml/validate-record",headers=h,json={"record_id":record["record_id"]});self.assertEqual(r.status_code,200,r.text)
            year=datetime.now(IST).year-1
            r=self.client.post("/api/ml/forecast",headers=h,json={"dept":"Engineering","month":f"{year}-11"});self.assertEqual(r.status_code,200,r.text)
            self.assertIn("model_version",r.json())
    def test_07_restart_persistence(self):
        e,_=self.login("employee")
        new=TestClient(create_app(self.store,self.secret))
        self.assertEqual(new.get("/api/auth/me",headers=e).status_code,200)
        self.assertTrue(any(s["status"]=="Approved" for s in new.get("/api/workspace",headers=e).json()["slips"]))
if __name__=="__main__": unittest.main()
