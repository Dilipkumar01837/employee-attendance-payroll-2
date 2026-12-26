# Frontend verification

Checked on 26 December 2026 with Node.js 24.24.0 and Chromium 158.0.8127.0, using fictional, tab-local data. The browser tests set a reproducible clock on 20 December and move it forward to test check-out. Screenshots show the test clock.

| Check | Result |
| --- | --- |
| TypeScript and Vite production build | Passed |
| Single-file offline build | Passed |
| Node rule tests | 16 passed, 0 failed |
| Playwright at 1366 × 940 | 12 passed, 0 failed |
| Playwright at 390 × 844 with touch | 12 passed, 0 failed |
| Offline layout check | 11 routes at 12 widths from 320 to 1440 px, no measured overflow or HTTP requests |
| Sample PDF | Desktop and mobile downloads succeeded. December WF-101 shows INR 64,500 gross, INR 5,500 deductions and INR 59,000 net. November aggregate sample shows INR 64,500.55 gross, INR 5,500.10 deductions and INR 59,000.45 net. |

## Reproduce

After installing dependencies in the frontend directory, run

```sh
npx playwright install chromium
npm test
npm run build
npm run test:e2e -- --workers=1
npm run demo
npm run test:demo
```

An existing Chromium executable can be selected with the CHROMIUM_PATH environment variable. Set EVIDENCE_DIR to an output directory before running test:e2e to capture the screenshots and example PDFs. The tracked [desktop](desktop.jpg) and [phone](mobile.jpg) images are representative captures.

## Browser coverage

1. Invalid credentials, keyboard sign-in, employee route guard, session restore, profile and holidays.
2. Check-in and check-out, invalid correction times, HR approval and corrected history.
3. Leave submission, overlap validation, HR review and visible employee status.
4. Directory paging, duplicate email prevention, add, search, edit, archive and restore.
5. Draft review, employee visibility before and after approval, PDF download.
6. Loading, empty and error previews on eight routes, retry and empty search.
7. Navigation, viewport checks and automated axe checks for selected WCAG 2.0 and 2.1 A and AA rules.
8. Withdrawal, notifications, rejection and session reset.
9. Explicit leave and absence states, nullable clock fields, and attendance/payroll department and employee search filters.
10. Inconsistent supplied payroll totals and a missing issued identity: visible warnings and disabled sample review/export.
11. Published aggregate payroll payload, decimal display, month filter, combined allowances/deductions and sample PDF download without invented components.
12. GenAI mount points, employee denial of HR routes, HR subnavigation and no AI or analytics requests from the demo.

The suite uses a Chromium phone viewport. Physical devices, other browsers, screen-reader usability, real API permissions, salary calculations and deployment require separate verification.

Integration mount screenshots: [desktop](desktop-insights.png) and [mobile](mobile-insights.png). Both intentionally show the disconnected state.
