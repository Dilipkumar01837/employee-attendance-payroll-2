# Shared backend and connected frontend

Integration follow-up for the missing feature/backend work. Created on an isolated branch from integration/team-review (34f8a8697e23e8f004ed8b8e918def65b19c021a), retaining teammate source attribution in integration/source-manifest.json. This is an academic release candidate using fictional records, not a production payroll system. Do not import real employee data.

## Run locally (PowerShell, from repo root)

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
$env:WORKFORCE_JWT_SECRET = (& .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))")
$env:WORKFORCE_SEED_PASSWORD = Read-Host "Choose a fictional demo password (12+ characters)"
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --factory --host 127.0.0.1 --port 8000
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev:connected
```

Open http://localhost:5173. Sign in with employee@example.test, hr@example.test or admin@example.test and the password you chose. These are deliberately fictional training accounts. The seed runs only when the database is empty; changing WORKFORCE_SEED_PASSWORD does not reset existing credentials. The original `npm run dev` retains the offline demo independent of the API. Open http://127.0.0.1:8000/docs for interactive API documentation; login there, then authorize with the returned bearer token. Connected UI tokens stay only in memory and refreshing requires sign-in. JWTs expire in one hour and logout revokes the session. Passwords use salted scrypt hashes. Seed year is the previous calendar year, so HR can choose a historical date/month for analytics and payroll.

## Modules
- Employee directory, attendance check-in/out using server IST, leave/correction workflow, payroll generation using Rakshitha's Decimal calculator, draft/review/admin approval, authorized PDF download, holidays, and audit logging.
- Authenticated workspace response contains only the logged-in employee's records (HR/Admin team scope); no password hashes or session secrets are exposed. The UI uses narrow commands for each mutation and reloads server state.
- Payroll generation and ML inference are documented in OpenAPI; the connected payroll UI supports viewing/review/approval and server PDF. Models are advisory, not automated decisions.
- Data seeded using Varshini's synthetic generator, ETL, and reconciliation; no ID suffix matching. For local demo, SQLite persists the small state with transactional updates. MongoDB is an opt-in adapter using the existing collection setup and indexes, requiring a replica set/Atlas and an isolated, empty database ending in `_dev`. Set MONGODB_URI and MONGODB_DATABASE before starting; never use operational or teammate databases. No live Mongo cluster tested here. This adapter reads the bounded demo dataset in a transaction; it is not suitable for unbounded production traffic.
- GenAI and analytics use the team's service functions. Enable AI only after a key and provider permission are available; see the provider configuration below. No raw employee records are passed in the report context. User-entered prompts must be fictional/non-sensitive. AI outputs are drafts. Without a key, endpoints return 503 rather than fabricated content.
- ML: from the root, run the teammate training commands (inside ml, using the same Python):
  ```
  python scripts/generate_data.py
  python scripts/train_models.py
  python scripts/run_predictions.py
  ```
  Model binaries are local, ignored by Git. Forecast endpoint accepts a department and last completed month; the server derives three months of approved payroll and attendance. Attendance validation takes a record_id; server resolves authoritative clocks and duplicate flag. Missing artifacts return 503. Use trusted locally generated artifacts only.
- PostgreSQL reporting remains in the data-engineering module; latest database branch migration must be reviewed with its owner before selecting the final deployment architecture. This branch deliberately retains the previously reviewed module snapshots rather than overriding latest teammate branches.

## Configure the generative AI provider

Groq is the recommended low-cost option for this fictional-data demonstration. It is distinct from xAI Grok. In a root-level `.env` file (ignored by Git), or in the backend process environment, set:

```dotenv
WORKFORCE_AI_ENABLED=1
WORKFORCE_AI_PROVIDER=groq
GROQ_MODEL=openai/gpt-oss-20b
GROQ_API_KEY=replace_with_your_rotated_key
```

Obtain or rotate your key in your [Groq Console](https://console.groq.com/keys). Never paste it into source code, commit it, or bundle it in Vite. Restart the backend after changing its environment. The same UI chat, report and draft routes will use the selected provider. Alternately set `WORKFORCE_AI_PROVIDER=openai` with `OPENAI_API_KEY` and optionally `OPENAI_MODEL`, or `WORKFORCE_AI_PROVIDER=xai` with `XAI_API_KEY` and optionally `XAI_MODEL`. Provider selection is server-only, with no automatic fallback or arbitrary endpoint URLs. Missing credentials/failed provider requests return 503. A single request has a 30-second timeout and a 2048-token output budget; usage quotas and fees remain provider/account dependent.

Run `python -m unittest backend.test_ai -v` for mocked provider contract and authenticated endpoint checks. These are not proof of real provider connectivity or model quality; a live smoke test using a fresh key is still required. Do not send actual employee or payroll data.

## Verify

```
python -m unittest backend.test_api -v
cd frontend
npm test
npm run build:connected
```

The connected browser smoke also passed against a real local Uvicorn server and Vite proxy: sign-in, employee-only navigation, persisted check-in, payroll view, logout, HR directory and live analytics. To repeat on a fresh isolated fixture, run `WORKFORCE_SEED_PASSWORD` in the test environment and `node tests/connected-smoke.mjs` from frontend (with Playwright Chromium installed).

The seven Python integration test methods exercise many HTTP assertions: credential validation, scoped data, forbidden cross-account access, logout, role-escalation rejection, employee CRUD, duplicate clock-in/out, leave conflicts, correction approval, duplicate payroll, review/approval, PDF ownership, analytics, AI failure handling, ML availability, and restart persistence. After trained model artifacts exist, both actual inference endpoints are exercised too.

## Remaining release gates

Live MongoDB/Atlas replica-set and PostgreSQL migration verification; production identity provisioning, rate limiting, TLS, secret rotation, retention and backups; review leave/payroll rules; run comprehensive connected-browser regression tests. No AWS deployment or main/develop merge was performed. Use only test data until all security and payroll policy gates are reviewed.


## Local verification on 2026-12-29

See [LOCAL_QA.md](LOCAL_QA.md) for executed checks, limitations and the connected browser regression command. Backend requirements now include the ML module's pinned dependencies so the documented training commands have matplotlib and compatible scikit-learn installed. On Windows with PowerShell script execution disabled, use `npm.cmd` in place of `npm`.
