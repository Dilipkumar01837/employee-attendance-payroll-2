"""Explicit versioned schema migration and optional insert-only SQLite import."""
import argparse, json, os, sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv
from .postgres_store import PostgresStore,migrate
from .store import SQLiteStore,COLLECTIONS

DEFAULT_DEPARTMENTS=['Engineering','People','Design','Operations','Marketing','Finance']
def departments(d):
    known={r['name'] for r in d['departments']}
    for name in sorted(set(DEFAULT_DEPARTMENTS)|{p['dept'] for p in d['people']}):
        if name not in known: d['departments'].append({'name':name,'active':True,'description':''})

def import_sqlite(source,dsn,backup_dir):
    source=Path(source).resolve()
    if not source.is_file(): raise ValueError('Source SQLite database not found')
    out=Path(backup_dir);out.mkdir(parents=True,exist_ok=True)
    backup=out/('sqlite-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%f')+'.sqlite3')
    with closing(sqlite3.connect(source.as_uri()+'?mode=ro',uri=True)) as src, closing(sqlite3.connect(backup)) as dest: src.backup(dest)
    with SQLiteStore(str(backup)).transaction() as d: source_state=d
    departments(source_state)
    store=PostgresStore(dsn)
    with store.transaction(True) as dest:
        for key in COLLECTIONS:
            pk='record_id' if key=='shifts' else 'name' if key=='departments' else 'id'
            existing={r[pk]:r for r in dest[key]}
            for row in source_state[key]:
                if row[pk] in existing:
                    if existing[row[pk]]!=row: raise ValueError('Destination differs from source; refusing overwrite: '+key)
                else: dest[key].append(row)
    with store.transaction() as dest:
        counts={k:{'source':len(source_state[k]),'destination':len(dest[k])} for k in COLLECTIONS}
        for k in COLLECTIONS:
            pk='record_id' if k=='shifts' else 'name' if k=='departments' else 'id'
            rows={r[pk]:r for r in dest[k]}
            assert all(rows.get(r[pk])==r for r in source_state[k]),'Imported record mismatch: '+k
    report={'backup':str(backup),'counts':counts,'verified':True}
    (out/'migration-verification.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    load_dotenv(Path(__file__).resolve().parents[1]/'.env')
    parser=argparse.ArgumentParser();parser.add_argument('--from-sqlite');parser.add_argument('--backup-dir',default='.local/backups')
    args=parser.parse_args();dsn=os.environ.get('DATABASE_MIGRATION_URL') or os.environ.get('DATABASE_URL')
    if not dsn: raise SystemExit('Configure DATABASE_URL or DATABASE_MIGRATION_URL')
    migrate(dsn)
    if args.from_sqlite: print(json.dumps(import_sqlite(args.from_sqlite,dsn,args.backup_dir),indent=2))
    else: print('Schema migrations applied')
