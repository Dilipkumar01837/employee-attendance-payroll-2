"""Normalized PostgreSQL persistence behind the existing bounded workspace contract.

Writers serialize before reading to preserve multi-record business invariants. Reads
use a consistent snapshot. Only changed rows are written; no JSON state blob.
"""
import copy
from contextlib import contextmanager
from datetime import date, datetime, time, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo
from pathlib import Path
import hashlib
import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from .store import COLLECTIONS

LOCK = 8172001

def migrate(dsn):
    with psycopg.connect(dsn) as c:
        c.execute('SELECT pg_advisory_xact_lock(%s)', (LOCK,))
        c.execute('CREATE SCHEMA IF NOT EXISTS workforce_app')
        c.execute('CREATE TABLE IF NOT EXISTS workforce_app.schema_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())')
        for path in sorted(Path(__file__).with_name('migrations').glob('*.sql')):
            content=path.read_text(encoding='utf-8-sig'); digest=hashlib.sha256(content.encode()).hexdigest()
            existing=c.execute('SELECT checksum FROM workforce_app.schema_migrations WHERE version=%s',(path.name,)).fetchone()
            if existing:
                if existing[0]!=digest: raise RuntimeError('Applied migration has changed: '+path.name)
                continue
            c.execute(content)
            c.execute('INSERT INTO workforce_app.schema_migrations(version,checksum) VALUES (%s,%s)',(path.name,digest))

def value(v):
    if isinstance(v,Decimal): return float(v)
    if isinstance(v,time): return v.strftime('%H:%M')
    if isinstance(v,(date,datetime)): return v.isoformat()
    return v

class PostgresStore:
    def __init__(self,dsn):
        if not dsn: raise RuntimeError('DATABASE_URL is required; run python -m backend.migrate first')
        self.dsn=dsn

    def _read(self,c):
        d={k:[] for k in COLLECTIONS}
        queries={
          'departments':'SELECT * FROM workforce_app.departments ORDER BY name',
          'people':'SELECT * FROM workforce_app.employees ORDER BY id',
          'users':'SELECT * FROM workforce_app.users ORDER BY id',
          'sessions':'SELECT id,user_id AS "user",extract(epoch FROM expires)::double precision AS expires FROM workforce_app.sessions ORDER BY id',
          'shifts':'SELECT record_id,person,work_date AS date,state,start_time AS start,end_time AS "end",working_hours,started_at,ended_at FROM workforce_app.attendance ORDER BY work_date,record_id',
          'requests':'SELECT r.id,r.person,r.kind,r.from_date AS "from",r.to_date AS "to",r.reason,r.status,c.start_time AS start,c.end_time AS "end" FROM workforce_app.leave_requests r LEFT JOIN workforce_app.attendance_corrections c ON c.request_id=r.id ORDER BY r.id',
          'slips':"SELECT p.*,s.issued_name,s.issued_dept,s.issued_title FROM workforce_app.payroll p JOIN workforce_app.payslips s ON s.payroll_id=p.id ORDER BY p.month,p.id",
          'audit':'SELECT * FROM workforce_app.audit_logs ORDER BY timestamp,id',
          'reports':'SELECT * FROM workforce_app.reports ORDER BY created_at,id',
        }
        for key,q in queries.items():
            for source in c.execute(q):
                row={k:value(v.astimezone(ZoneInfo('Asia/Kolkata') if key=='shifts' else timezone.utc)) if isinstance(v,datetime) else value(v) for k,v in source.items()}
                if key=='shifts':
                    for k in ('started_at','ended_at'):
                        if row[k] is None: row.pop(k)
                if key=='requests' and row['kind']!='Correction': row.pop('start');row.pop('end')
                if key=='slips':
                    row['month']=row['month'][:7]
                    row['issuedTo']={k:row.pop('issued_'+k) for k in ('name','dept','title')}
                d[key].append(row)
        return d

    def _upsert(self,c,table,row,key='id'):
        columns=list(row)
        q=sql.SQL('INSERT INTO workforce_app.{} ({}) VALUES ({}) ON CONFLICT ({}) DO UPDATE SET {}').format(
          sql.Identifier(table),sql.SQL(',').join(map(sql.Identifier,columns)),sql.SQL(',').join(sql.Placeholder() for _ in columns),sql.Identifier(key),
          sql.SQL(',').join(sql.SQL('{}=EXCLUDED.{}').format(sql.Identifier(k),sql.Identifier(k)) for k in columns if k!=key))
        c.execute(q,list(row.values()))

    def _save(self,c,before,d):
        for k,table,key in [('departments','departments','name'),('people','employees','id'),('users','users','id'),('shifts','attendance','record_id'),('requests','leave_requests','id'),('slips','payroll','id'),('audit','audit_logs','id'),('reports','reports','id'),('sessions','sessions','id')]:
            old={r[key]:r for r in before[k]}; new={r[key]:r for r in d[k]}
            removed=old.keys()-new.keys()
            if removed and k!='sessions': raise ValueError('Physical deletion is not supported; archive records instead')
            for rid in removed: c.execute('DELETE FROM workforce_app.sessions WHERE id=%s',(rid,))
            for rid,r in new.items():
                if r==old.get(rid): continue
                row=dict(r)
                if k=='shifts':
                    row={a:row.get(b) for a,b in [('record_id','record_id'),('person','person'),('work_date','date'),('state','state'),('start_time','start'),('end_time','end'),('working_hours','working_hours'),('started_at','started_at'),('ended_at','ended_at')]}
                if k=='requests': row={a:row[b] for a,b in [('id','id'),('person','person'),('kind','kind'),('from_date','from'),('to_date','to'),('reason','reason'),('status','status')]}
                if k=='slips':
                    row.pop('issuedTo');row['month']+='-01'
                    for n in ('basic','housing','allowance','pension','tax','gross','net'): row[n]=Decimal(str(row[n]))
                if k=='sessions': row={'id':r['id'],'user_id':r['user'],'expires':datetime.fromtimestamp(r['expires'],timezone.utc)}
                self._upsert(c,table,row,key)
                if k=='requests' and r['kind']=='Correction': self._upsert(c,'attendance_corrections',{'request_id':r['id'],'start_time':r['start'],'end_time':r['end']},'request_id')
                if k=='slips': self._upsert(c,'payslips',{'payroll_id':r['id'],**{'issued_'+n:r['issuedTo'][n] for n in ('name','dept','title')}},'payroll_id')

    @contextmanager
    def transaction(self,write=False):
        with psycopg.connect(self.dsn,row_factory=dict_row,connect_timeout=5) as c:
            if write: c.execute('SELECT pg_advisory_xact_lock(%s)',(LOCK,))
            else: c.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
            c.execute("SET LOCAL statement_timeout='15s'")
            d=self._read(c); before=copy.deepcopy(d) if write else None
            yield d
            if write: self._save(c,before,d)
