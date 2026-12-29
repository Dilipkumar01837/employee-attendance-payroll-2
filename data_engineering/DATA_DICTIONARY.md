# Synthetic data dictionary and assumptions

All records and names are invented. Seed 42 is the default. `person` refers to an employee `id`; `record_id` identifies an observation. ISO dates use the Asia/Kolkata business-day convention and clock values are local `HH:MM` wall times. There are no actual timestamps for shifts, overnight shifts, holiday calendar, personnel changes, or historical department assignments. All employees are active throughout the period. The calendar includes every Monday–Friday, including holidays. There are no ongoing rows in the current generator, although the contracts accept them.

| Table | Fields and meaning |
|---|---|
| `users` | `id`, `employee_id`, `email`, `role`, `active`; fictional identity metadata, no authentication secret. |
| `employees` | `id`, `name`, `email`, `dept`, `title`, `role`, `joined`, `active`. Departments use the six ML handoff names. IDs here are `WF-000101` onward and are not byte-for-byte identical to the ML branch IDs. |
| `attendance_raw` | `record_id`, `person`, `date`, `state`, nullable `start`, `end`, `working_hours`. States are `closed`, `leave`, `absent` or `ongoing`. Observed records can be defective or duplicated. |
| `attendance_labels` | `record_id`, `defect`, binary `review`. Events: `none`, `missing_in`, `missing_out`, `reversed`, `short`, `hours`, `duplicate`. Both observations of an injected duplicate carry the duplicate label. Labels describe the simulator, not real quality. |
| `attendance` | Accepted operational observations. Required shifts must have plausible matching clock duration; leave/absence have null clocks; ongoing has a start only. First valid row in input order wins for each `(person,date)`; further valid records are in the duplicate report. Invalid observations are rejected even when first. |
| `leaves` | `id`, `person`, `from`, `to`, `kind`, `reason`, `status`; one approved fictional casual day for each generated leave day. Not an implementation of leave policy. |
| `payroll` | `id`, `person`, `month` (`YYYY-MM`), `basic`, `housing`, `allowance`, `gross`, `pension`, `tax`, `net`, `status`. Monetary components are whole INR. Constraints: gross = basic + housing + allowance; net = gross − pension − tax. `(person,month)` is unique. Values are deliberately simple and are not statutory payroll calculations. |
| `audit` | `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `timestamp` in ISO UTC form; one synthetic dataset-generation event, not a complete audit trail. |

## Feature and reporting fields

`attendance_features` represents labelled raw observations: minutes from midnight, missing-clock flags, duplicate-person-day flag, elapsed clock hours and absolute difference from `working_hours`. Missing values remain null. `review` is a target and is not a predictor. `period` is the record month.

`department_month` groups accepted attendance and payroll by current employee department and month. `net`, `employee_count` and `average_net` are from payroll; `attendance_rate` is closed/ongoing divided by accepted person-days; `mean_hours` is the average accepted closed duration. Rejected defective days are not imputed and can bias the result. `payroll_features` contains previous and prior net, rolling mean, growth, headcount, attendance rate, target-month sine/cosine and next-month target. `department_features` averages monthly measures for clustering. There is no training, imputation fit, clustering assignment or prediction in this module.

The `workforce_operational` tables retain ISO date and month strings from CSV. The separate `workforce_reporting` tables store `work_date` as a date and `month` as the first day of a month. Reporting facts are loaded copies, not automatically synchronized with operational writes. `attendance_monthly` and `payroll_monthly` are independent aggregate views; `department_monthly` joins them at `(dept, month)`. `scheduled_days` means accepted attendance observations, not an independently generated complete schedule.

Quarantined observations do not appear in either the numerator or denominator of the attendance rate, so `scheduled_days` can undercount the actual schedule. Excluding present shifts can lower the measured rate relative to a complete schedule, while other patterns of missing observations can have different effects. Review rejection counts and reasons with each report; do not interpret the accepted-row rate as complete attendance coverage. Resolving quarantined days or changing the denominator requires agreement with the backend, payroll and analytics owners.

## Provisional decisions

One person-day is the canonical attendance key, and one person-month is the payroll key. This prevents split shifts and requires discussion with the backend. The first valid duplicate is retained without consulting labels; no missing or wrong clock is reconstructed. PostgreSQL foreign keys protect employee references in both schemas. Operational SQL constraints do not enforce all ETL checks; application validation remains necessary. Audit actors may be system identifiers and are not foreign keys. Current department rather than historical department is used for all months. Agree calendars, roles, permissions, leave rules, payroll precision, rounding, data retention and reporting definitions with owners before using real data. JSON logs contain counts and metadata, while rejected CSVs contain record fields and must be handled appropriately if adapted to non-synthetic inputs.

## Integration decisions

Synthetic payroll uses whole INR integers; payroll-cloud uses two-decimal INR and a different aggregate shape. Agree the authoritative precision, mapping and schema before integrating real payroll. IDs are opaque: ML examples such as `WF-101` and this generator's `WF-000101` are not interchangeable. Operational and reporting copies require an agreed synchronization strategy. Attendance rates use accepted rows and do not represent a complete independent schedule.
