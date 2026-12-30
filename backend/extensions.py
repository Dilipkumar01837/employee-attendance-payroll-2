"""Connected management views; teammate calculator and ML artifacts remain authoritative."""
import json, os, secrets
from collections import defaultdict,Counter
from datetime import datetime,timezone
from decimal import Decimal
from pathlib import Path
from fastapi import Depends,HTTPException,Query,Response
from . import schemas as S
from .security import hash_password

def register(app,store,access,auth,require_team,audit,amount_fields,limiter):
    def admin(p):
        if p['role']!='Admin': raise HTTPException(403,'Admin access required')
    @app.post('/api/payroll/preview')
    def preview(body:S.Salary,c=Depends(auth)):
        with access(c) as (_,p): require_team(p)
        try: return amount_fields(body.model_dump())
        except ValueError: raise HTTPException(422,'Deductions cannot exceed gross salary')
    @app.get('/api/departments')
    def departments(c=Depends(auth)):
        with access(c) as (d,p): return d['departments']
    @app.post('/api/departments',status_code=201)
    def create_department(body:S.Department,c=Depends(auth)):
        with access(c,True) as (d,p):
            admin(p)
            if any(r['name'].lower()==body.name.lower() for r in d['departments']): raise HTTPException(409,'Department already exists')
            row=body.model_dump()|{'active':True};d['departments'].append(row);audit(d,p,'create','department',body.name);return row
    @app.patch('/api/departments/{name}')
    def update_department(name:str,body:S.DepartmentPatch,c=Depends(auth)):
        with access(c,True) as (d,p):
            admin(p);row=next((r for r in d['departments'] if r['name']==name),None)
            if row is None: raise HTTPException(404,'Department not found')
            if not body.active and any(x['active'] and x['dept']==name for x in d['people']): raise HTTPException(409,'Move or archive active employees first')
            row.update(body.model_dump());audit(d,p,'update','department',name);return row
    @app.post('/api/employees/{id}/account',status_code=201)
    def provision(id:str,body:S.Account,c=Depends(auth)):
        with access(c,True) as (d,p):
            admin(p);employee=next((r for r in d['people'] if r['id']==id and r['active']),None)
            if not employee: raise HTTPException(404,'Active employee not found')
            if any(u['employee_id']==id for u in d['users']): raise HTTPException(409,'Login account already exists')
            d['users'].append({'id':'U-'+secrets.token_hex(12),'employee_id':id,'email':employee['email'],'role':employee['role'],'active':True,'password_hash':hash_password(body.password)})
            audit(d,p,'provision','account',id);return {'status':'created'}
    @app.get('/api/audit')
    def audit_history(page:int=Query(1,ge=1),pageSize:int=Query(25,ge=1,le=100),c=Depends(auth)):
        with access(c) as (d,p):
            admin(p);rows=sorted(d['audit'],key=lambda r:r['timestamp'],reverse=True)
            return {'items':rows[(page-1)*pageSize:page*pageSize],'total':len(rows),'page':page,'pageSize':pageSize}
    @app.get('/api/ml/dashboard')
    def dashboard(dept:str=Query('Engineering',max_length=60),c=Depends(auth)):
        with access(c) as (d,p):
            require_team(p);ids={r['id'] for r in d['people'] if r['dept']==dept};monthly=defaultdict(lambda:Decimal('0'))
            for r in d['slips']:
                if r['person'] in ids and r['status']=='Approved': monthly[r['month']]+=Decimal(str(r['net']))
        root=Path(os.environ.get('WORKFORCE_MODEL_DIR',str(Path(__file__).resolve().parents[1]/'ml/models')))
        try:
            meta=json.loads((root/'model_metadata.json').read_text())
            metrics=meta['metrics'];info={'version':meta['version'],'trained':meta['trained'],'source':meta['source'],'metrics':metrics,'split':meta['split']}
        except (OSError,ValueError,KeyError): raise HTTPException(503,'Train the local models before opening model evaluation')
        return {'history':[{'month':m,'net':float(v)} for m,v in sorted(monthly.items())], 'model':info,
          'limitations':'Synthetic training and evaluation only. Clusters describe the training dataset, not current employees. Predictions are advisory; never use them for individual pay or employment decisions.'}
    @app.post('/api/ml/review-batch')
    def review_batch(body:S.Forecast,offset:int=Query(0,ge=0),c=Depends(auth)):
        from ml.services import validate_attendance_record
        from ml.src.inference import ModelError
        with access(c) as (d,p):
            require_team(p);ids={r['id'] for r in d['people'] if r['dept']==body.dept}
            rows=[r for r in d['shifts'] if r['person'] in ids and r['date'][:7]==body.month]
        duplicates=Counter((r['person'],r['date']) for r in rows)
        results=[]
        try:
            for r in rows[offset:offset+25]:
                payload={k:r[k] for k in ('record_id','date','state','start','end','working_hours')};payload['duplicate']=duplicates[(r['person'],r['date'])]>1
                results.append(validate_attendance_record(payload)|{'date':r['date'],'person':r['person']})
        except ModelError: raise HTTPException(503,'Trained model unavailable')
        except ValueError: raise HTTPException(422,'Attendance data cannot be evaluated')
        return {'items':results,'total':len(rows),'offset':offset,'pageSize':25}
    @app.get('/api/reports')
    def reports(c=Depends(auth)):
        with access(c) as (d,p): require_team(p);return [{k:r[k] for k in ('id','created_at','kind')} for r in reversed(d['reports'])]
    @app.get('/api/reports/{id}/download')
    def report_download(id:str,c=Depends(auth)):
        with access(c) as (d,p):
            require_team(p);r=next((r for r in d['reports'] if r['id']==id),None)
            if not r: raise HTTPException(404,'Report not found')
            return Response(r['body'],media_type='text/plain',headers={'Content-Disposition':'attachment; filename=workforce-report.txt'})
    @app.post('/api/ai/payroll-summary')
    async def payroll_explanation(body:S.Forecast,c=Depends(auth)):
        with access(c) as (d,p):
            require_team(p);limiter.check('ai:'+p['id'],6,60)
            ids={r['id'] for r in d['people'] if body.dept=='All departments' or r['dept']==body.dept}
            rows=[r for r in d['slips'] if r['person'] in ids and r['month']==body.month and r['status']=='Approved']
            if len(rows)<3: raise HTTPException(409,'At least three approved statements are required for an aggregate explanation')
            context={'department':body.dept,'month':body.month,'approved_statement_count':len(rows),
              'gross_total':str(sum((Decimal(str(r['gross'])) for r in rows),Decimal(0))),
              'net_total':str(sum((Decimal(str(r['net'])) for r in rows),Decimal(0)))}
        if os.environ.get('WORKFORCE_AI_ENABLED')!='1': raise HTTPException(503,'AI service not configured')
        try:
            from services.report_service import generate_hr_report
            result=await generate_hr_report(context)
        except Exception: raise HTTPException(503,'AI service unavailable')
        with access(c,True) as (d,p):
            row={'id':'REP-'+secrets.token_hex(12),'created_by':p['id'],'created_at':datetime.now(timezone.utc).isoformat(),'kind':'payroll-summary','body':result}
            d['reports'].append(row);audit(d,p,'generate','report',row['id'])
        return {'report':result}
