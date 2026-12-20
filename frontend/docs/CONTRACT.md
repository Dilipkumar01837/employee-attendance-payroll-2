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
{"person":"WF-101","date":"2026-12-18","start":"09:04","end":"18:10"}
```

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
{"id":"WF-101-2026-12","person":"WF-101","issuedTo":{"name":"Ananya Rao","dept":"Design","title":"Product Designer"},"month":"2026-12","basic":40000,"housing":16000,"allowance":8500,"pension":2400,"tax":3100,"net":59000,"status":"Draft"}
```

The issued identity is a snapshot. The UI reads net pay from the sample statement. Production totals, currency precision, payroll generation and rounding belong to the payroll service. Confirm whether the wire format will use decimal strings or integer paise. The server must check ownership and approval status before returning a PDF.

## Integration checklist

1. Confirm role spelling, page numbering and error structure. The proposed list shape is `{items, total, page, pageSize}` with a one-based contract. The demo paginates local arrays.
2. Replace the demo identity and storage at the workspace boundary. Use the authenticated user and server-scoped collections. Disable demo credentials and account switching in a live environment.
3. Map 401 to sign-in, 403 to denied access, 409 to a conflict message and 422 to validated fields. On retry, reload authoritative state before resubmitting a write.
4. Confirm the company calendar, balances, pending-leave reservations, check-out policy, archive behavior and pay approval permissions. Keep server authorization independent of route visibility.
5. Retain the UI tests, then add integration coverage for authorized and forbidden requests against the actual endpoints. Confirm that analytics and AI screens can use the shared layout once their owner supplies them.

## State previews

After sign-in, append `?state=loading`, `?state=empty` or `?state=error` to a hash route, for example `#/attendance?state=error`. **Try again** returns to the normal demo screen. Search for a nonexistent name to test an empty table. Use an invalid demo password or overlapping leave dates to see validation messages.
