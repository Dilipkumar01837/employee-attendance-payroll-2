> Historical pre-PostgreSQL verification. See [current verification](../docs/VERIFICATION.md) for the completed migration and new UI checks.

# Local connected QA - 2026-12-29

Executed with AI assistance (OpenAI Codex), on integration/backend-completion. All records and inputs were fictional. No deployment or main/teammate branch changes.

## Results

| Check | Result |
| --- | --- |
| Python 3.12.10, Node 24.18.0, npm ci, pip check | Passed |
| FastAPI :8000 health, Swagger, OpenAPI | HTTP 200 |
| Vite :5173 connected mode and API proxy | Passed |
| Backend integration + mocked provider tests | 11 passed; both trained ML inference paths exercised |
| Frontend rule tests | 16 passed |
| Connected TypeScript and production build | Passed |
| ML module tests | 29 passed |
| Payroll module tests | 9 passed |
| Data engineering module tests | 18 passed; no live MongoDB connection established |
| Existing connected browser smoke | Passed: employee/HR login, check-in, directory, analytics, payroll |
| New connected browser regression | Passed: all roles; employee creation; leave submission, approval and rejection; PDF download; payroll calculation through API and HR review/Admin approval through UI; desktop/mobile navigation |
| Browser diagnostics | No page errors, console errors or failed requests in successful regression run |
| Live Groq openai/gpt-oss-20b | Three requests total: chat, report, draft each HTTP 200 with nonempty output; no output-quality claim |
| ML forecast and attendance validation over live HTTP | Both HTTP 200 using locally trained synthetic artifacts |
| Persistence | API tests and actual backend restart retained QA employee records and attendance |
| Visual inspection | Desktop 1366x940 and mobile 390x844 screenshots inspected; mobile routes checked for horizontal overflow |

## Verified changes

Approved future leave previously produced no attendance row if none existed. The regression failed with zero rows before the fix. Approval now creates one leave observation for each working day and updates existing observations; attendance and analytics agree.

Backend requirements reuse the ML owner's pinned requirements. Previously installed scikit-learn 1.10.0 hit Windows Application Control and matplotlib was missing. Installing the module's supported versions (including scikit-learn 1.7.2) resolved training without changing Windows policy. Models remain local and ignored.

Provider failure tests now cover authentication failure, unavailable model, rate limit and server failures (401/404/429/500/503), checking sanitized errors. These are mocked failure checks; only the three success requests used the live provider. No retries or provider fallback were added.

Local logs, browser evidence and reports are excluded from Git. Existing SQLite data was retained; tests added clearly named fictional QA records.

## Repeat the browser regression

With backend and frontend running, set WORKFORCE_SEED_PASSWORD in the shell to the local seed password. From frontend:

```powershell
$env:CHROMIUM_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node tests/connected-regression.mjs
```

Use a fictional test workspace: this test adds employee, leave and payroll records. It does not call a paid AI service. Browser evidence is written to ignored `.local/`. The existing connected-smoke test assumes no attendance check-in for today; do not repeat it against an already checked-in account.

Run ML tests from `ml`, payroll tests from `modules/payroll-cloud`, and data-engineering tests from root. If pytest's default Windows temp directory is inaccessible, select a fresh directory beneath `.local/` using `--basetemp`. Vite required normal filesystem access outside the agent sandbox to read parent directories.

## Remaining boundaries

- SQLite is the verified local store. MongoDB needs an Atlas/replica-set URI and an isolated development database; no live cluster was tested.
- PostgreSQL reporting requires its own connection configuration and migration review. It is not required for this SQLite demonstration.
- Payroll creation and ML inference are available through authenticated API/Swagger; dedicated connected UI forms for those operations are not implemented. Payroll viewing/review/approval/PDF are connected UI features.
- Creating an employee makes a directory record, not a login account. Demo identities are seeded separately.
- Groq usage was authorized as free-only by the user. Billing balance was not independently inspected; no additional live requests were made after the three successes.
- Broader browser/device/accessibility coverage and production readiness remain outside this local smoke/regression run. Existing nonfatal Starlette deprecation and joblib core-detection warnings were observed.
- No AWS deployment. Secrets, SQLite databases, model binaries and generated evidence were not committed.
