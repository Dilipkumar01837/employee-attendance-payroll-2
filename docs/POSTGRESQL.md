# PostgreSQL architecture and operations

The application now uses PostgreSQL as its single primary database. Varshini's original MongoDB and reporting code remains unchanged for attribution and historical reproducibility; MongoDB is not used or required by the application. The normalized `workforce_app` schema reuses the reporting module's department/month aggregate concepts. The existing `workforce_reporting` schema is not altered. **Update the project synopsis and PPT to show this revised architecture.**

```mermaid
erDiagram
 DEPARTMENTS ||--o{ EMPLOYEES : contains
 EMPLOYEES ||--o| USERS : authenticates
 USERS ||--o{ SESSIONS : opens
 EMPLOYEES ||--o{ ATTENDANCE : records
 EMPLOYEES ||--o{ LEAVE_REQUESTS : requests
 LEAVE_REQUESTS ||--o| ATTENDANCE_CORRECTIONS : corrects
 EMPLOYEES ||--o{ PAYROLL : receives
 PAYROLL ||--|| PAYSLIPS : snapshots
 EMPLOYEES ||--o{ AUDIT_LOGS : performs
 EMPLOYEES ||--o{ REPORTS : generates
```

Employee IDs, password hashes, foreign keys and issued payslip identities survive migration. Payroll uses NUMERIC(14,2) with gross/net reconciliation constraints. Person/date and person/month unique constraints prevent duplicate attendance/payroll. Sessions have expiry indexes; database-backed request budgets survive API restarts. SQL values are bound parameters. Payroll calculations remain Rakshitha's Decimal calculator. Ashwini's trained artifacts provide advisory ML; no model output changes pay or personnel decisions.

For compatibility with the existing academic workspace API, the adapter reads normalized tables into a bounded workspace snapshot and writes only changed rows. A transaction-scoped PostgreSQL advisory lock serializes writers before validation; read transactions use repeatable-read snapshots. This favors correctness for the demo dataset over large-scale throughput. Replace broad reads with scoped repository queries before loading production-sized data.

## Local or hosted PostgreSQL

Set DATABASE_URL to the runtime role connection string and DATABASE_MIGRATION_URL to an owner with schema migration permission. Use TLS with `sslmode=verify-full` and a trusted CA for hosted services. No credentials are hardcoded. PostgreSQL is mandatory for normal API startup; SQLiteStore is used only when explicitly injected into isolated tests.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m backend.migrate --from-sqlite backend/local.sqlite3
```

Stop the API's writes before importing. The import creates a SQLite online backup under ignored `.local/backups/`, copies records transactionally, compares every source record, and writes a count report. It is insert-only: exact reruns add no duplicates; conflicting destination records abort rather than overwrite newer data. It does not delete or modify the source SQLite state. Backups contain password hashes/session data; keep them private and off shared cloud folders for production.

Migration SQL files run in filename order with an immutable checksum ledger. Never edit an applied file; add a new numbered migration. The runtime role needs USAGE on the schema and SELECT/INSERT/UPDATE on application tables, plus DELETE only for sessions/rate_limits. It must not be a superuser or schema owner. `python -m backend.provision` applies migrations and grants for Docker; it does not reset existing role passwords.

This workstation uses an isolated PostgreSQL 18 cluster in `.local/postgres` on **127.0.0.1:55432**. The previously installed service on 5432 is untouched. Start the isolated cluster if the machine restarts:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' -D "$PWD\.local\postgres" -l "$PWD\.local\postgres.log" -o '-h 127.0.0.1 -p 55432' start
```

Use PostgreSQL's [initdb](https://www.postgresql.org/docs/18/app-initdb.html) and [pg_ctl](https://www.postgresql.org/docs/18/app-pg-ctl.html) documentation for other installations. The local cluster was initialized with SCRAM authentication, not trust authentication.

## Backup and restore

Retain the pre-migration SQLite backups. Before later schema changes take a `pg_dump --format=custom` using a private connection environment; restore with `pg_restore` into a **new** verification database. Compare counts, money totals, identities and login behavior before switching DATABASE_URL. Never restore over an active database without a reviewed recovery plan. Keep migration owner credentials out of the runtime container. Schedule encrypted off-host backups and periodically test restoration before production.

## API additions

Open `/docs` for request/response schemas. HR/Admin: POST `/api/payroll/preview`, existing POST `/api/payroll`, GET `/api/ml/dashboard`, POST `/api/ml/review-batch`, existing forecast/record validation, GET `/api/reports`, GET `/api/reports/{id}/download`, POST `/api/ai/payroll-summary`. Admin: POST/PATCH `/api/departments`, GET `/api/audit`, POST `/api/employees/{id}/account`. Department listing requires login. Employee creation remains separate from account provisioning; new account provisioning is Admin-only and never accepts a role elevation from the client.

AI payroll explanations require at least three approved statements and pass aggregate totals only. Attendance reports pass aggregate counts only. Chat/content inputs must be fictional and non-sensitive. Provider responses are drafts, not verified company policy. Local AI budgets are six requests per user per minute; login budgets are 60 attempts per client address per five minutes. No automatic paid-provider fallback or retries.
