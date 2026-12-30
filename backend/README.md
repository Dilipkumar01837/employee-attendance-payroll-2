# Authenticated PostgreSQL backend

Run from the repository root using `python -m uvicorn backend.main:app --factory --host 127.0.0.1 --port 8000`. The root `.env` supplies DATABASE_URL, WORKFORCE_JWT_SECRET, optional initial fictional WORKFORCE_SEED_PASSWORD and server-only AI settings. Missing PostgreSQL configuration fails startup rather than falling back to another database.

See [setup and migration instructions](../docs/POSTGRESQL.md), [root setup](../README.md), [test evidence](../docs/VERIFICATION.md), and interactive `/docs` for all routes. `/api/health` checks the database and identifies PostgreSQL. Normal operation requires neither MongoDB nor SQLite. The legacy Mongo adapter and original data-engineering module remain for attribution; SQLite is injected only into isolated tests and read for explicit migration.

## Authorization and state

JWT sessions expire after one hour; logout or account archival invalidates access. Passwords use salted scrypt hashes. Employee workspace responses contain only that employee's data and approved payroll. HR/Admin endpoints require the appropriate role on the server. Only Admin can approve reviewed payroll, provision employee logins, manage departments or read audit history. Nobody may approve their own payroll or leave request. Employee email changes for an existing login require a separate migration rather than silently changing identity.

Payroll preview and creation use the existing Decimal calculator; no statutory deduction rates are inferred. Database NUMERIC types and reconciliation checks protect stored totals. PDFs use the issued identity snapshot. Foreign keys and unique constraints protect normalized relationships. Transactional writer serialization prevents duplicate concurrent operations. API rate limits use shared PostgreSQL counters; provider details and database errors are sanitized. Production proxy/TLS/identity/backup gates are documented separately.

## AI and ML

Groq defaults to openai/gpt-oss-20b when WORKFORCE_AI_PROVIDER=groq. The key remains server-only. Disabled/unavailable AI returns an error rather than a fabricated response. AI reports use aggregate data; payroll explanations require at least three approved statements. Saved reports have authenticated downloads. Free-plan quotas are provider/account dependent; avoid repeated live tests.

ML uses the existing trained local artifacts. Dashboard cluster assignments and evaluation metrics come from the saved synthetic training evaluation and are clearly distinguished from live payroll history. Unknown departments or missing history/artifacts return explicit errors. Batch attendance review evaluates 25 records per page and never changes attendance or payroll.

## Tests

```powershell
.\.venv\Scripts\python.exe -m unittest backend.test_api backend.test_ai -v
# TEST_DATABASE_URL must be an isolated test role able to create disposable databases.
.\.venv\Scripts\python.exe -m unittest backend.test_postgres.PostgresIntegrationTest -v
```

PostgreSQL tests create randomly named workforce_qa_*_dev databases and remove only those databases. Tests cover the existing workflows plus migrations, backups, precise money, concurrent duplicate payroll, department/account permissions, archival, session expiry, shared rate limits, report isolation and quoted SQL parameter input. Existing module tests run from their documented module directories. No live Groq call occurs in Python unit tests.
