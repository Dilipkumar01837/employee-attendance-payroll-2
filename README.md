# WorkForce AI - connected PostgreSQL workspace

FastAPI, React and PostgreSQL integrate the team's employee, attendance, leave, payroll, ML and GenAI modules. This branch is an academic application using fictional data; it is not a production payroll certification. The existing frontend design and teammate module ownership are preserved.

## Run locally

Use Python 3.12, Node 24 and PostgreSQL. From the repository root:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
# Copy .env.example to .env only on a fresh checkout; preserve an existing .env.
# Set DATABASE_URL (restricted runtime role), DATABASE_MIGRATION_URL (owner),
# WORKFORCE_JWT_SECRET and a fictional WORKFORCE_SEED_PASSWORD locally.
.\.venv\Scripts\python.exe -m backend.migrate
# For an existing SQLite workspace, back up/import before starting the API:
# .\.venv\Scripts\python.exe -m backend.migrate --from-sqlite backend/local.sqlite3
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --factory --host 127.0.0.1 --port 8000
```

Provision runtime-role grants as described in [PostgreSQL setup](docs/POSTGRESQL.md). PostgreSQL is the only normal application database. No MongoDB credentials are needed. An existing database is never silently reset or reseeded.

In another terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev:connected -- --host 127.0.0.1 --port 5173 --strictPort
```

Open http://127.0.0.1:5173. Demo accounts are employee@example.test, hr@example.test and admin@example.test with the password configured when the database was initially seeded. Passwords and API keys are not published here. API documentation: http://127.0.0.1:8000/docs. Original offline UI remains available via `npm.cmd run dev`.

## Connected features

- Employee attendance, corrections, leave workflow, profile and authorized PDF payslips.
- HR employee records, payroll generation with server-calculated previews, review and approval separation, filters/history and AI reports/drafts.
- Admin department availability, employee login provisioning, payroll approval and paginated audit history.
- HR/Admin ML dashboard: historical payroll, actual forecasts, attendance review batches, saved evaluation metrics and training-data department clusters. All model results are advisory.
- Groq openai/gpt-oss-20b, server-only credentials, explicit unavailable/rate-limit handling, aggregate payroll explanations and downloadable saved reports.

For ML, run the team's `generate_data.py`, `train_models.py` and `run_predictions.py` scripts from `ml` using the root virtual environment. Artifacts remain local and ignored. For Groq, set WORKFORCE_AI_ENABLED=1, WORKFORCE_AI_PROVIDER=groq and GROQ_API_KEY in the root .env; use fictional prompts and review provider quotas before live calls.

## Documentation

- [Database architecture, ER diagram, migrations and backups](docs/POSTGRESQL.md)
- [Backend/API details](backend/README.md)
- [Verification evidence and remaining limits](docs/VERIFICATION.md)
- [Docker and deployment preparation](docs/DEPLOYMENT.md)

Update the project synopsis and PPT to show **one PostgreSQL primary database**, replacing the previous MongoDB/PostgreSQL split. No AWS deployment is performed on this branch.

## Source attribution and layout

| Owner / module | Published commit | Integration path |
| --- | --- | --- |
| Dilip frontend | [2010267](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/2010267805cb6d78989092db58ffcad0af99cfc8) | frontend/ |
| Varshini data engineering | [9a2e8ee](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/9a2e8eebe9efade5d5dc1ecbacd23e6c012d65d5) | data_engineering/ |
| Ashwini ML | [28c3bed](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/28c3bed8243c6ad62554ce3c7e9174ec57ab9a0d) | ml/ |
| Rakshitha payroll/cloud | [47c3ed3](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/47c3ed3ab3957931433a55b6974c238696408b30) | modules/payroll-cloud/ |
| Vanishree GenAI/analytics | [59dff2a](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/59dff2a2d876f32a5f0b134c0eeea401d842b383) | modules/genai-analytics/ |

The manifest records original Git blob SHA, source path and destination. Source snapshots are imported with attribution rather than rewritten as teammate commits. The GenAI scaffold has overlapping frontend files, so it remains separate. Root README is the integration handoff; original branch histories remain on GitHub.
