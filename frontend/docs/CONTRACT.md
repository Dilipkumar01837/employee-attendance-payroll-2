# Frontend handoff to integration

The UI uses typed fixtures. The endpoint names below are proposals to reconcile with the FastAPI OpenAPI schema when it becomes available. No endpoint is assumed to be live. Keep the UI independently testable while the integration owner maps server responses into the shapes in [domain.ts](../src/domain.ts) and [contract.ts](../src/contract.ts).

## Route map

| UI hash route | Visible to | Proposed API under /api |
| --- | --- | --- |
| Sign-in and account menu | All | POST /auth/login, GET /auth/me, POST /auth/logout |
| #/ and #/profile | Signed-in user | GET /auth/me, attendance, balances and authorized request counts |
| #/people and #/people/{id} | HR, Admin | GET /employees, GET /employees/{id}, POST /employees, PATCH /employees/{id} |
| #/attendance | All, team scope for HR and Admin | GET /attendance, POST /attendance/check-in, POST /attendance/check-out |
| #/leave | All, review for HR and Admin | GET /leaves, POST /leaves, PATCH /leaves/{id}/status, corresponding attendance correction endpoints |
| #/holidays | All | GET /holidays |
| #/payroll | All, team scope for HR and Admin | GET /payroll/me, GET /payroll, PATCH /payroll/{id}/status, GET /payroll/{id}/payslip |

## Data shapes

Date-only values use YYYY-MM-DD. Payroll months use YYYY-MM. Shift times in these views use local 24-hour IST. For production, map authoritative server timestamps to Asia/Kolkata and retain the original instants. The view combines leave and correction histories into a discriminated union.

Example employee response

```json
{"id":"WF-101","name":"Ananya Rao","email":"ananya@example.test","dept":"Design","title":"Product Designer","role":"Employee","joined":"2024-09-21","active":true}
```

Example attendance response

```json
{"record_id":"R000000001","person":"WF-000101","date":"2025-12-18","state":"closed","start":"09:04","end":"18:10","working_hours":9.1}
```

The attendance view now accepts `record_id`, explicit `state` and nullable `start`, `end` and `working_hours` from the published data-engineering dictionary. The table uses record IDs as stable keys and displays supplied recorded hours. It displays leave and absence separately with no clock values. An older ongoing record or a closed shift missing a valid clock pair displays as incomplete. Corrections in the demo apply to worked records only. Raw rejected and duplicate ETL observations belong in the data-quality handoff and should not silently appear as canonical attendance.

Example employee submissions

```json
[
  {"kind":"Casual","from":"2026-12-21","to":"2026-12-22","reason":"Family visit"},
  {"kind":"Correction","from":"2026-12-14","to":"2026-12-14","start":"09:14","end":"18:25","reason":"Forgot to sign out"}
]
```

Send each request separately. Derive the employee and permissions from the authenticated session. Responses add id, person and status. Allowed status changes in this demo are Pending to Approved or Rejected by someone else with review access, or Pending to Cancelled by the requester. A correction approval updates the matching day only.

Example monthly statement, using whole INR for this fixture

```json
{"id":"WF-101-2026-12","person":"WF-101","issuedTo":{"name":"Ananya Rao","dept":"Design","title":"Product Designer"},"month":"2026-12","basic":40000,"housing":16000,"allowance":8500,"gross":64500,"pension":2400,"tax":3100,"net":59000,"status":"Draft"}
```

The complete issued identity snapshot is optional in the incoming UI type because the generator provides only the employee ID and name. The view identifies the missing snapshot and disables sample review/approval and PDF export until complete. Both gross and net come from the supplied statement. The UI checks supplied values at paise precision and flags inconsistent statements and disables these actions instead of replacing the supplied values. This is a local presentation safeguard, not production payroll validation. Production totals, currency precision, payroll generation and rounding belong to the payroll service. The payroll generator supplies two-decimal INR strings; confirm their transport and the canonical schema with the integration owner. The server must check ownership and approval status before returning a PDF.

## Payroll-cloud handoff

Reviewed the [payroll calculator](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/blob/7be5c5be6df793b3b0ed1bb2ac9c8e7fb0a242fc/payroll/calculator.py) and [JSON payslip generator](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/blob/7be5c5be6df793b3b0ed1bb2ac9c8e7fb0a242fc/payslips/generator.py), which use Python Decimal and return aggregate salary fields. The source also includes calculator and JSON tests and Docker configuration; no running HTTP API or server-issued PDF is established by this branch.

```json
{"employee_id":"EMP002","employee_name":"Rahul","payroll_month":"January-2027","basic_salary":"30000.25","allowances":"5000.30","gross_salary":"35000.55","deductions":"2000.10","net_salary":"33000.45","generated_at":"2027-01-31T10:00:00"}
```

`mapGeneratedPayroll(row, meta)` in domain.ts is a presentation mapper for this shape. It preserves opaque employee IDs, requires explicit server-owned record ID and status, validates the two-decimal representation, and normalizes English Month-YYYY or YYYY-MM to YYYY-MM for the month filter. It does not round salary, convert the unzoned generation timestamp, invent approval, generate payroll or split combined amounts into PF, tax or housing. The UI shows aggregate fields as supplied and checks reconciliation in integer paise; detailed data-engineering fixtures remain supported. The integration owner must supply the complete issued employee snapshot and permissions, reconcile the canonical IDs, and map actual endpoints. Sample PDF export remains local demonstration only; the generator emits JSON, not a PDF. Duplicate handling and all payroll rules remain server responsibilities.

## Published teammate contracts reviewed on 25 December 2026

| Source | What is available | Frontend handoff |
| --- | --- | --- |
| [Data engineering dictionary and README](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/tree/9a2e8eebe9efade5d5dc1ecbacd23e6c012d65d5/data_engineering) | Fictional employee and operational attendance/leave/payroll records, ETL, MongoDB access helpers, PostgreSQL reporting and PySpark comparison source | Match field names, explicit states/nulls, statement totals, and six department labels. Team attendance and payroll offer department filters. |
| [ML backend integration handoff](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/blob/28c3bed8243c6ad62554ce3c7e9174ec57ab9a0d/ml/docs/backend_integration.md) | Python inference functions, model training, tests and proposed POST /api/ml/forecast and /api/ml/validate-record | Preserve the service boundary. Forecasting needs three consecutive completed department months, net INR, headcount and a fractional attendance rate. Record validation needs record_id, date, state, nullable HH:MM clocks and hours, and a server-computed duplicate flag. Advisory responses require the model version and disclaimer. No browser model execution or automatic payroll/disciplinary action. |

The ML generator uses IDs such as WF-101; the data-engineering generator uses IDs such as WF-000101. The same suffix or seed does not establish that the records refer to the same fictional employee. Preserve IDs as opaque exact strings. Do not join by suffix or coerce them to numbers. Demo-created directory IDs use a separate namespace; real IDs come from the backend. The user identity and employee identity also differ in the data-engineering users table (employee_id is the link).

Operational attendance reporting uses the accepted-row denominator from data engineering, which omits quarantined records. It differs from the ML simulator's schedule/calendar and duplicate policy. Confirm a canonical dataset and denominator before connecting the models. Do not infer missing attendance from the absence of a row or display an uncalibrated review score as a probability of wrongdoing. Generated ML artifacts/reports are intentionally ignored by Git; the repository contains code and documented demonstration results, not a running inference service.

Sanjhana still owns all real endpoint wiring, authorization and the canonical data/session boundary. Vanishree owns AI interfaces and analytics charts; Rakshitha owns payroll calculation, testing and cloud. The frontend retains its existing demo with compatible types and no external calls.

## GenAI / analytics UI handoff — 26 December 2026

Reviewed Vanishree's [PR #2](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/pull/2) at [59dff2a](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/tree/59dff2a2d876f32a5f0b134c0eeea401d842b383). The [FastAPI source](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/blob/59dff2a2d876f32a5f0b134c0eeea401d842b383/backend/main.py) declares these POST routes:

| UI mount | Role (demo only) | Endpoint | Published request → response |
| --- | --- | --- | --- |
| #/assistant | Employee, HR, Admin | /api/ai/chat | question (1-2000 chars), optional context (up to 5000) → response |
| #/insights | HR, Admin | /api/analytics/summary | aggregate dict → nullable counts/rate and distributions |
| #/insights/reports | HR, Admin | /api/ai/report | nonempty data dict → report |
| #/insights/drafts | HR, Admin | /api/ai/draft | content_type (1-100 chars), instructions (1-2000) → draft |

The frontend exposes the route registry and wire types (insightsContract.ts), a shared layout mount (Insights.tsx), guarded navigation and a truthful not-connected view. All four routes remain offline and do not transmit data. No copied AI components, chart logic, report/draft implementation or LLM calls. Existing demo data is unchanged.

### Integration gate for Sanjhana and Vanishree
- Both branches create overlapping files at frontend/package.json, frontend/index.html, frontend/src/main.tsx, frontend/vite.config.ts and frontend/tsconfig.json. Do not replace the core shell with the standalone analytics App. Preserve existing core pages and navigation; extract Vanishree's content-only views into a namespaced module and mount through InsightSlot children after coordinating the merge. Reconcile package dependencies and lockfile (her charts use Recharts), scope CSS instead of importing her global sidebar/reset styles.
- Standalone module currently posts to hard-coded localhost:8000 and uses sample aggregates. Do not enable these calls in the fictional workspace. Use the authenticated API base/client selected by integration owner; establish actual server authorization and role scoping before enabling any routes. The published AI endpoints lack visible auth dependencies; CORS and prompt instructions are not access control.
- Do not send payroll, employee IDs, private personnel data, or unrestricted browser-provided context to the LLM. Resolve authorized data server-side; use verified aggregate report data and confirm denominator, period, and units. Analytics counts may be null; never display null as zero. The published summary passes supplied counts through and computes attendance percent (0-100 scale) only when missing and total is positive. The published weekly chart is illustrative.
- Never expose OPENAI_API_KEY in the frontend. Backend should keep provider errors generic (503 for AI service unavailable, 422 for invalid request, 400 for analytics failure); treat AI outputs as untrusted drafts for human review. No automatic employee decisions, no automatic sending of drafted messages.
- Verify real authenticated request and denial paths, narrow schema/validation, loading/error handling, cancellation on sign-out, no stale result leakage across users, accessible charts and mobile CSS before declaring live integration complete.

## Integration checklist

1. Confirm canonical employee/user ID mapping, role spelling, page numbering and error structure. The proposed list shape is `{items, total, page, pageSize}` with a one-based contract. The demo paginates local arrays.
2. Replace the demo identity and storage at the workspace boundary. Use the authenticated user and server-scoped collections. Disable demo credentials and account switching in a live environment.
3. Map 401 to sign-in, 403 to denied access, 409 to a conflict message and 422 to validated fields. On retry, reload authoritative state before resubmitting a write.
4. Confirm the company calendar, balances, pending-leave reservations, check-out policy, archive behavior and pay approval permissions. Keep server authorization independent of route visibility.
5. Retain the UI tests, then add integration coverage for authorized and forbidden requests against the actual endpoints. Confirm that analytics and AI screens can use the shared layout once their owner supplies them.

## State previews

After sign-in, append `?state=loading`, `?state=empty` or `?state=error` to a hash route, for example `#/attendance?state=error`. **Try again** returns to the normal demo screen. Search for a nonexistent name to test an empty table. Use an invalid demo password or overlapping leave dates to see validation messages.
