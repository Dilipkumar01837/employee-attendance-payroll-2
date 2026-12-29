# WorkForce AI — team integration review

> Backend integration candidate: see [backend/README.md](backend/README.md) for the authenticated connected workspace, setup and test status. The original offline demo description below is retained for reproducibility.

This isolated integration candidate combines the available team submissions without modifying their feature branches or merging into main/develop. It is a **local fictional-data demonstration**, not production payroll or authenticated backend.

## Source attribution and layout

| Owner / module | Published commit | Integration path |
| --- | --- | --- |
| Dilip frontend | [2010267](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/2010267805cb6d78989092db58ffcad0af99cfc8) | frontend/ |
| Varshini data engineering | [9a2e8ee](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/9a2e8eebe9efade5d5dc1ecbacd23e6c012d65d5) | data_engineering/ |
| Ashwini ML | [28c3bed](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/28c3bed8243c6ad62554ce3c7e9174ec57ab9a0d) | ml/ |
| Rakshitha payroll/cloud | [47c3ed3](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/47c3ed3ab3957931433a55b6974c238696408b30) | modules/payroll-cloud/ |
| Vanishree GenAI/analytics | [59dff2a](https://github.com/Dilipkumar01837/employee-attendance-payroll-2/commit/59dff2a2d876f32a5f0b134c0eeea401d842b383) | modules/genai-analytics/ |

The manifest records original Git blob SHA, source path and destination. Source snapshots are imported with attribution rather than rewritten as teammate commits. The GenAI scaffold has overlapping frontend files, so it remains separate. Root README is the integration handoff; original branch histories remain on GitHub. The backend/integration feature branch was not published when this snapshot was taken.

## Run in VS Code (Windows PowerShell)

```powershell
git fetch origin
git switch integration/team-review
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r integration/requirements.txt
.\.venv\Scripts\python.exe integration/generate_demo.py
cd frontend
npm ci
npm run dev
```

Open the Vite URL and choose HR or Admin, then sign in and select **HR insights → Analytics**. The demo password is Workday26. The integration snapshot is also checked in for reproducibility and offline viewing. Generate it again after changing source inputs; formatting can differ after prettier.

## Verified integration path

Synthetic data (seed 42, 60 employees, calendar 2025) → Varshini's ETL and reconciliation checks → Rakshitha's Decimal payroll calculator (all 720 ledger statements checked) and JSON payslip generator (one in-memory sample) → Vanishree's aggregate analytics function → Ashwini's regression, classification and clustering training functions on the ETL features → aggregate-only frontend snapshot. No live employee records, API keys, user identifiers or model binaries are in the snapshot. The demo workspace's editable records remain separate from the historical synthetic analytics dataset; report counts use accepted observations, with unobserved records explicitly separated. No live AI calls, database writes, or AWS operations.

ML metrics are synthetic demonstrations, not evidence of real-world model quality, and forecasts have no effect on wages or personnel decisions. No real authentication, MongoDB/PostgreSQL wiring, provider credentials or production role enforcement is established by this candidate. The assistant/report/draft pages intentionally remain unavailable pending integration. The existing standalone GenAI code remains available for its owner to adapt once the secure backend is published.

## Next gates

- Sanjana: finalize authentication, role authorization, scoped data retrieval, database and service contracts; never expose an unauthenticated payroll or LLM endpoint.
- Vanishree: mount content-only GenAI views within the shared workspace using the authenticated API, remove hardcoded localhost/sample inputs and use human-reviewed outputs.
- Rakshitha: run deployment checks only after approval and verified credentials, billing and architecture.
- All: exercise actual authenticated user journeys, cross-user access denial, database reconciliation, model evaluation on a representative dataset, and review before merging.
