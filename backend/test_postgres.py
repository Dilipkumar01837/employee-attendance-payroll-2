"""Real PostgreSQL tests. Requires a database-creating TEST_DATABASE_URL role.
Only randomly named databases created by this test are dropped.
"""
import os, tempfile, uuid, unittest
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timedelta,timezone
from pathlib import Path
from dotenv import load_dotenv
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
from fastapi.testclient import TestClient
from backend.test_api import IntegrationTest
from backend.main import create_app,IST
from backend.postgres_store import PostgresStore,migrate
from backend.migrate import import_sqlite
from backend.store import SQLiteStore
from backend.rate_limit import RateLimiter
from fastapi import HTTPException

load_dotenv(Path(__file__).resolve().parents[1]/'.env')

def database():
    base=os.environ['TEST_DATABASE_URL']; name='workforce_qa_'+uuid.uuid4().hex+'_dev'
    with psycopg.connect(base,autocommit=True) as c: c.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name)))
    return name,make_conninfo(base,dbname=name)

def remove(name):
    assert name.startswith('workforce_qa_') and name.endswith('_dev')
    with psycopg.connect(os.environ['TEST_DATABASE_URL'],autocommit=True) as c: c.execute(sql.SQL('DROP DATABASE {}').format(sql.Identifier(name)))

@unittest.skipUnless(os.environ.get('TEST_DATABASE_URL'),'TEST_DATABASE_URL not configured')
class PostgresIntegrationTest(IntegrationTest):
    @classmethod
    def setUpClass(cls):
        cls.name,cls.dsn=database();migrate(cls.dsn);cls.store=PostgresStore(cls.dsn)
        cls.secret='postgres-test-secret-not-for-production-42';cls.password='test-demo-password-42'
        cls.client=TestClient(create_app(cls.store,cls.secret,cls.password))
    @classmethod
    def tearDownClass(cls): remove(cls.name)
    def test_08_management_and_models(self):
        e,_=self.login('employee');h,_=self.login('hr');a,_=self.login('admin')
        self.assertEqual(self.client.get('/api/audit',headers=h).status_code,403)
        self.assertEqual(self.client.get('/api/audit',headers=a).status_code,200)
        self.assertEqual(self.client.post('/api/departments',headers=h,json={'name':'QA Group'}).status_code,403)
        self.assertEqual(self.client.post('/api/departments',headers=a,json={'name':'QA Group'}).status_code,201)
        self.assertEqual(self.client.post('/api/departments',headers=a,json={'name':'qa group'}).status_code,409)
        body={'name':'Fictional New Login','email':'new-login@example.test','dept':'QA Group','title':'QA','joined':datetime.now(IST).date().isoformat()}
        created=self.client.post('/api/employees',headers=h,json=body);self.assertEqual(created.status_code,201,created.text)
        type(self).qa_id=created.json()['id']
        account='/api/employees/'+self.qa_id+'/account'
        self.assertEqual(self.client.post(account,headers=h,json={'password':'fictional-password-42'}).status_code,403)
        self.assertEqual(self.client.post(account,headers=a,json={'password':'fictional-password-42'}).status_code,201)
        self.assertEqual(self.client.post(account,headers=a,json={'password':'fictional-password-42'}).status_code,409)
        r=self.client.post('/api/auth/login',json={'email':body['email'],'password':'fictional-password-42'});self.assertEqual(r.status_code,200)
        own={'Authorization':'Bearer '+r.json()['access_token']}
        self.assertEqual(len(self.client.get('/api/workspace',headers=own).json()['people']),1)
        self.assertEqual(self.client.patch('/api/departments/QA%20Group',headers=a,json={'active':False,'description':''}).status_code,409)
        pay={'basic':'0.10','housing':'0.20','allowance':'0','pension':'0.01','tax':'0.02'}
        self.assertEqual(self.client.post('/api/payroll/preview',headers=e,json=pay).status_code,403)
        self.assertEqual(self.client.post('/api/payroll/preview',headers=h,json=pay).json(),{'gross':0.3,'net':0.27})
        self.assertEqual(self.client.post('/api/payroll/preview',headers=h,json=pay|{'tax':'100'}).status_code,422)
        for path in ['/api/ml/dashboard','/api/reports']:
            self.assertEqual(self.client.get(path,headers=e).status_code,403)
            self.assertEqual(self.client.get(path,headers=h).status_code,200)
        r=self.client.post('/api/ml/review-batch',headers=h,json={'dept':'Engineering','month':str(datetime.now(IST).year-1)+'-11'})
        self.assertEqual(r.status_code,200,r.text);self.assertEqual(len(r.json()['items']),25)
        self.assertEqual(self.client.get('/api/reports/missing/download',headers=e).status_code,403)
        # Archive prevents login while preserving the account and history.
        self.assertEqual(self.client.patch('/api/employees/'+self.qa_id,headers=h,json=body|{'active':False}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/me',headers=own).status_code,401)
        self.assertEqual(self.client.patch('/api/employees/'+self.qa_id,headers=h,json=body|{'active':True}).status_code,200)
    def test_09_concurrent_duplicate_payroll(self):
        h,_=self.login('hr')
        body={'person':self.qa_id,'month':datetime.now(IST).strftime('%Y-%m'),'basic':'25000.01','housing':'5000.02','allowance':'0','pension':'2000.01','tax':'0'}
        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses=list(pool.map(lambda _:self.client.post('/api/payroll',headers=h,json=body).status_code,range(2)))
        self.assertEqual(sorted(statuses),[201,409])
        with psycopg.connect(self.dsn) as c:
            row=c.execute('SELECT count(*),sum(net) FROM workforce_app.payroll WHERE person=%s',(self.qa_id,)).fetchone()
            self.assertEqual(row[0],1);self.assertEqual(str(row[1]),'28000.02')
    def test_10_shared_rate_limit_and_expiry(self):
        limiter=RateLimiter(self.store)
        limiter.check('test:quota',2,60);limiter.check('test:quota',2,60)
        with self.assertRaises(HTTPException) as exc: RateLimiter(self.store).check('test:quota',2,60)
        self.assertEqual(exc.exception.status_code,429)
        h,_=self.login('hr')
        with self.store.transaction(True) as d:
            for session in d['sessions']: session['expires']=0
        self.assertEqual(self.client.get('/api/auth/me',headers=h).status_code,401)
    def test_11_migration_idempotence_and_conflict(self):
        name,dsn=database()
        try:
            migrate(dsn);migrate(dsn)
            with tempfile.TemporaryDirectory() as tmp:
                source=tmp+'/source.sqlite3';store=SQLiteStore(source)
                create_app(store,self.secret,self.password)
                first=import_sqlite(source,dsn,tmp+'/backups');second=import_sqlite(source,dsn,tmp+'/backups')
                self.assertEqual(first['counts'],second['counts'])
                self.assertTrue(Path(first['backup']).exists())
                with store.transaction(True) as d: d['people'][0]['name']='Changed source'
                with self.assertRaises(ValueError): import_sqlite(source,dsn,tmp+'/backups')
                with PostgresStore(dsn).transaction() as d: self.assertNotEqual(d['people'][0]['name'],'Changed source')
        finally: remove(name)

    def test_12_report_privacy_download_and_quoted_input(self):
        from llm_client import LLMClient
        h,_=self.login('hr');e,_=self.login('employee')
        captured=[]
        async def generate(self,system,user):
            captured.append(user)
            return "Mocked aggregate report for route verification."
        with patch.dict(os.environ,{'WORKFORCE_AI_ENABLED':'1'}),patch.object(LLMClient,'generate',generate):
            r=self.client.post('/api/ai/payroll-summary',headers=h,json={'dept':'All departments','month':str(datetime.now(IST).year-1)+'-11'})
            self.assertEqual(r.status_code,200,r.text)
        self.assertNotIn('@example.test',captured[0]);self.assertNotIn('WF-000',captured[0])
        reports=self.client.get('/api/reports',headers=h).json();self.assertTrue(reports)
        path='/api/reports/'+reports[0]['id']+'/download'
        self.assertEqual(self.client.get(path,headers=e).status_code,403)
        self.assertEqual(self.client.get(path,headers=h).text,r.json()['report'])
        body={'name':"Fictional O'Example",'email':'quoted@example.test','dept':'Engineering','title':"QA 'quoted'",'joined':datetime.now(IST).date().isoformat()}
        created=self.client.post('/api/employees',headers=h,json=body)
        self.assertEqual(created.status_code,201,created.text)
        self.assertEqual(created.json()['name'],body['name'])
