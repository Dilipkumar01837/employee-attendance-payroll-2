# Verification record - PostgreSQL completion

Executed 29-30 December 2026 on `integration/backend-completion`, continuing from `20bd500`. Implementation and QA were assisted by OpenAI Codex. Records and prompts were fictional. This report distinguishes executed checks from deployment preparation.

## Database migration evidence

An isolated PostgreSQL 18 cluster was created on loopback port 55432 using SCRAM authentication. The existing PostgreSQL service on 5432 was not changed. Runtime access uses a separate non-superuser role. The original SQLite file was retained; online backups and count reports are in ignored `.local/backups/`.

| Imported entity | SQLite source | PostgreSQL destination |
| --- | ---: | ---: |
| Employees | 15 | 15 |
| Attendance | 2,968 | 2,968 |
| Leave/correction requests | 107 | 107 |
| Payroll and issued snapshots | 145 | 145 |
| Users | 3 | 3 |
| Audit entries | 19 | 19 |
| Sessions | 2 | 2 |

Six department records were derived from the existing department names. Every imported record, including password hashes, was compared after migration. An exact second import produced unchanged counts. Conflicting changes in a separate test database were rejected without overwrite. Later QA deliberately added fictional records, so current application counts are higher than this migration baseline.

## Automated results

| Suite | Verified result |
| --- | --- |
| Existing backend integration and mocked AI | 11 passed |
| Real PostgreSQL integration | 12 passed |
| Frontend domain rules | 16 passed |
| ML module | 29 passed |
| Payroll module | 9 passed |
| Data engineering module | 18 passed |
| Existing desktop/mobile Playwright suite | 24 passed |
| Standalone demo | 11 routes across 12 widths; offline network and PDF checks; zero issues |
| Connected PostgreSQL browser regression | Payroll UI generation, server preview, HR review, Admin approval, actual ML forecast and batch review, departments, audit and desktop/tablet/mobile layouts passed |
| Connected production build | TypeScript and Vite passed |
| Docker Compose configuration | Parsed successfully with `config --quiet`; images/runtime not built or exercised |

The counted unit/integration/browser suites total 119 tests, excluding standalone route checks and the direct connected scripts. PostgreSQL tests use disposable uniquely named databases; no existing application database is deleted. Existing SQLite tests remain isolated fixtures.

PostgreSQL regressions cover preserved relationships, exact decimal sums, simultaneous payroll creation (one 201 and one 409), role restrictions, account provisioning/archive access denial, expired sessions, shared rate limits, report download isolation, quoted SQL input and insert-only migration reruns. Provider error contracts exercise 401/404/429/500/503 using mocks, without exposing provider response details. ML outputs and evaluation metrics are from trained local artifacts; no accuracy or prediction values were fabricated.

## Live AI evidence

Actual Groq `openai/gpt-oss-20b` calls succeeded for chat and attendance reports during the initial browser attempts, and for payroll-summary and content draft in the focused live browser run. The focused run also verified rendered nonempty output and text download. A saved attendance report download returned HTTP 200. Interrupted browser attempts are not counted as complete passes. Subsequent regression reruns disabled live AI to conserve the user's confirmed free quota. These are connectivity/output checks, not certification of AI output quality or billing balance.

## Defects found and corrected

- SQLite backup connections were not explicitly closed, causing Windows file-lock cleanup failures. Connections are now closed deterministically; the migration regression passes.
- Employee creation could submit before asynchronously loaded departments were ready. Loading disables submission, department selection initializes after loading, and lookup failures are surfaced.
- New selection controls had ambiguous accessible labels. Explicit labels allow reliable keyboard/browser interaction.
- A late model-dashboard response could overwrite the selected forecast month. Model actions wait for dashboard readiness, and the default excludes the current incomplete month. The browser regression asserts the selected month remains correct.
- Connected privileged profile controls offered archive/edit operations that the backend refused. Controls now follow the same role restrictions.

Screenshots and full command output remain under ignored `.local/`. Desktop model results and populated mobile audit views were visually inspected. Successful connected tests reject page errors, console errors and failed network requests. The original frontend design and teammate module implementations were retained.

## Restart persistence

The API was stopped, the isolated PostgreSQL cluster was cleanly restarted with pg_ctl, and the API was started again. Counts in employees, attendance, leave_requests, payroll, users, sessions, reports and audit_logs, plus the exact total payroll net amount, matched the pre-restart snapshot. Backend health, Swagger and the frontend-proxied health endpoint returned HTTP 200 and identified PostgreSQL. Evidence is in `.local/restart-before.json` and `.local/restart-after.json`.

The existing connected smoke and connected-regression scripts also passed against PostgreSQL, including real check-in/check-out, leave submission/approval/rejection and server PDF download.

## Reproduce connected checks

With the fictional local workspace and both servers running, set WORKFORCE_SEED_PASSWORD in the test shell and CHROMIUM_PATH to an installed Chrome/Chromium executable. From `frontend`, run `node tests/postgres-workspace.mjs` for new UI workflows or `node tests/connected-regression.mjs` for the existing full workflow. Both add clearly named fictional records. `node tests/ai-connected.mjs` performs actual provider requests; run it only with permission/free quota. WORKFORCE_AI_TASKS accepts a comma-separated subset of chat, report, payroll-summary and draft. Leave WORKFORCE_LIVE_AI unset for the ordinary PostgreSQL UI regression to avoid extra usage.

## Scope and remaining gates

No MongoDB credentials are required for the application. Hosted PostgreSQL needs a private connection string, certificate validation and migration-owner/runtime separation. Docker configuration is prepared and syntax-checked; Docker runtime/image verification remains pending because Docker Desktop was not running. Nothing was deployed to AWS and no paid infrastructure was created.

The persistence adapter still loads a bounded academic workspace and serializes writers for correctness; production-scale access requires scoped queries and load testing. ML training is synthetic, cluster outputs describe training departments, and estimates must not drive employment or individual pay decisions. Account provisioning is implemented, but production password recovery/rotation and organization identity management require a separate design. TLS, backup/restore drills, monitoring, dependency review and deployment approval remain release gates. Nonfatal tool warnings included Starlette's test-client deprecation and Windows sandbox/Docker-config access warnings.

Use the updated [PostgreSQL architecture](POSTGRESQL.md) and [deployment checklist](DEPLOYMENT.md). Update the synopsis and PPT to match the single PostgreSQL architecture.
