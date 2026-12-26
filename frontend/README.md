# WorkForce AI frontend

Dilip Kumar C · React, TypeScript, Vite and React Router · `feature/frontend`

This independently runnable UI uses fictional employee records. It demonstrates employee, HR and administrator tasks in one browser tab. It does not authenticate real users, connect to a database, pay salaries or send data to a server.

![Employee workspace at desktop width](docs/desktop.jpg)

[Phone layout](docs/mobile.jpg) · [UI handoff and sample payloads](docs/CONTRACT.md) · [Test evidence](docs/TESTING.md)

## Run locally

Use Node.js 22.13+ or Node.js 24 with npm. From the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL shown by Vite. For an offline demonstration, run `npm run demo` and open `demo/index.html` directly in a browser. That file bundles the app, font and PDF exporter. Normal builds use `npm run build` and `npm run preview`.

## 25 December frontend update

The attendance and payroll screens now match the published data-engineering field vocabulary. Leave, absence and incomplete shifts have distinct labels; recorded hours and supplied gross pay are shown directly. HR and Admin can filter team attendance and payroll by department. Statements missing a snapshot or containing unreconciled totals cannot be reviewed or downloaded in the demo. See the [teammate contract review](docs/CONTRACT.md). No teammate modules are bundled or invoked.

The payroll UI also accepts the published payroll-cloud generator format: decimal-string amounts, combined allowances and deductions, and named months. The November sample demonstrates decimal values in the table, statement and sample PDF. The browser does not run the payroll calculator or issue payments.

This release uses a versioned demo storage key (v4) for the new record shape. Previous v3 fictional tab state is left untouched; the updated demo begins with new sample records.

## 26 December UI integration handoff

The existing navigation now includes AI assistant for signed-in demo users and HR insights (analytics, reports and drafts) for HR/Admin. These are safe mount points, not a replacement for Vanishree's standalone module. They explicitly show not connected and make no requests. The [GenAI handoff](docs/CONTRACT.md#genai--analytics-ui-handoff--26-december-2026) includes the published endpoints, role boundaries, and overlapping scaffold files to reconcile with Sanjhana. No storage format change is required.

## Demonstrate the workflows

Choose an account on the sign-in screen to fill the demo fields. Switch accounts from the sidebar or sign out from the account menu. Records persist across account changes and refreshes within the same tab when session storage is available. Use **Reset demo data** on the sign-in screen for a fresh start.

| Account | Demonstration |
| --- | --- |
| Employee · Ananya Rao | Check in and out, correct a previous shift, request or withdraw leave, open your profile and download approved sample payslips. |
| HR · Kabir Sen | Search the employee directory, onboard a fictional employee, edit or archive a record, review team requests and mark a payroll draft reviewed. |
| Admin · Meera Shah | Manage employee profiles, view team attendance and approve a reviewed statement issued to another person. |

For a short handoff demo, submit leave for a future weekday as Employee. Switch to HR, open **Leave**, review the first pending request and approve it. Return to Employee to verify its status. In **Payroll**, HR can review Ananya’s draft, then Admin can approve it. Employee can then download the newly approved statement.

## Project layout

- `src/main.tsx` contains the sign-in form, account switching, navigation and guarded routes.
- `src/ui.tsx` provides shared forms, dialogs, search, status labels and paginated tables.
- `src/Overview.tsx`, `People.tsx`, `Attendance.tsx`, `Leave.tsx` and `Payroll.tsx` contain the role-specific screens.
- `src/domain.ts` and `src/fixtures.ts` model the fictional UI states. Policies here are illustrative.
- `src/contract.ts` describes proposed typed Axios responses for the integration owner. It makes no requests.
- `tests/` covers business rules, browser workflows and the offline build.

## Scope and limitations

Use only fictional data. The demo accounts are public test fixtures. Client-side visibility rules help demonstrate the roles, but anyone with the page has the fixture data. Real authentication, access enforcement, server time, salary rules, approved documents and audit history belong to the integrated system.

An employee removal archives the profile, preserving history. The three demo accounts stay available for sign-in. Creating a profile adds a directory record only. Current-month drafts are sample statements. The single demo administrator cannot approve her own statement. Holidays and leave budgets are example company settings.
