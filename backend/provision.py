"""Deployment migration job: provision the least-privilege application login."""
import os
import psycopg
from psycopg import sql
from .postgres_store import migrate

def provision(dsn,password):
    if not password or len(password)<24: raise ValueError('Use a generated runtime password of at least 24 characters')
    migrate(dsn)
    with psycopg.connect(dsn) as c:
        if not c.execute("SELECT 1 FROM pg_roles WHERE rolname='workforce_runtime'").fetchone():
            c.execute(sql.SQL('CREATE ROLE workforce_runtime LOGIN PASSWORD {}').format(sql.Literal(password)))
        c.execute('GRANT USAGE ON SCHEMA workforce_app TO workforce_runtime')
        c.execute('GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA workforce_app TO workforce_runtime')
        c.execute('GRANT DELETE ON workforce_app.sessions,workforce_app.rate_limits TO workforce_runtime')
        c.execute('REVOKE ALL ON workforce_app.schema_migrations FROM workforce_runtime')

if __name__=='__main__':
    provision(os.environ['DATABASE_MIGRATION_URL'],os.environ['POSTGRES_APP_PASSWORD'])
    print('Migrations and runtime grants complete; existing login passwords are not reset')
