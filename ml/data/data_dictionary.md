# Synthetic data dictionary

Only the simulator writes raw files. Keep team data outside these paths. Seed 42 uses NumPy's default generator. All IDs are fictional strings. Times are same-day Asia/Kolkata wall times. No weekends, holiday calendar, night shifts or personnel changes are simulated. Samples contain the first ten rows of each raw table.

## employees.csv
- id (string) is the unique WF-101 through WF-280 linkage key.
- dept (string) is Engineering, People, Design, Operations, Marketing or Finance, in that order for all department vectors below. Counts are 42, 19, 24, 45, 28 and 22.
- joined (ISO date) is 2024-01-01. active (boolean) is true for everyone.

## attendance.csv
- record_id (string) is unique even for duplicates. person (string) references employees.id. date (YYYY-MM-DD) covers 261 weekdays of 2025 per person.
- state (category) is leave with probability 3.5%, absent with department probabilities 1.8%, 2.3%, 2%, 5%, 3.5%, 1.4%, otherwise closed. The first five employees are ongoing at each last weekday snapshot, overriding the draw.
- start and end (nullable HH:MM strings) represent observed clock times. Start averages 09:00 with a 22 minute standard deviation. Duration is normally distributed around 510, 477, 489, 495, 485 or 501 minutes with a 33 minute standard deviation, rounded and clipped to 360–630 minutes.
- working_hours (nullable decimal hours) is the separate duration rounded to two decimals. Leave and absence have no clocks or hours. Ongoing has only a start. No unpaid break is modeled.

## attendance_labels.csv
record_id (string) joins one to one. defect (category) records a single generator event per closed day. review (integer) is 0 for none and 1 for every injected event. These are simulation labels only.

| Event | Chance on closed days | Observation |
|---|---:|---|
| none | 94% | Unchanged |
| missing_in / missing_out | 1.2% each | Corresponding clock removed, duration retained |
| reversed | 0.8% | End 30 minutes before start |
| short | 0.8% | 20 minutes and 0.33 hours |
| hours | 1% | Two hours added to recorded duration |
| duplicate | 1% | Extra copy with a new ID, both marked for review |

## payroll.csv
person (string) and month (YYYY-MM) form the key. Amounts are integer INR. Round components to nearest rupee, ties to even. These invented formulas have no statutory meaning. Use the clean schedule before injecting clock defects.

- Monthly reference wage is drawn once per employee from a normal distribution with means 55000, 37000, 44000, 30000, 39000, 51000 and standard deviation 4500, floored at 19000 then rounded.
- basic = reference × (1 + 0.003 × months since January) × (1 − absent weekdays / scheduled weekdays). Leave is paid.
- housing = 40% of basic. allowance = 2500 + 130 per positive daily hour over eight on completed shifts + 2000 in March, June, September and December.
- gross = basic + housing + allowance. pension = 12% of basic. tax = 8% of gross above 40000, floored at zero. net = gross − pension − tax.

## Processed tables
Numeric measures are decimals unless indicated. Missing clocks remain null until pipeline imputation. No target or defect reason is used to clean predictive inputs.

- department_month uses dept and month. net is summed INR, employee_count is the integer statement count, average_net is INR per employee. attendance_rate is the fraction of distinct scheduled person-days closed or ongoing, including leave in the denominator. mean_hours averages observed closed durations in [1,14] after keeping one record per person-day. Remaining simulated measurement errors can bias this average.
- department_features averages those four measures plus net over months by dept. employee_count is a monthly average. assignments adds cluster (integer ID).
- payroll_features uses dept, period (target YYYY-MM), target (next aggregate INR), last_net and prior_net (one and two months back), mean3 (last three totals), growth (last_net / prior_net − 1), last employee_count and attendance_rate, month_sin and month_cos (sine and cosine of 2π × target month number / 12).
- attendance_features carries record_id, state, working_hours, period (record month), review, start_min and end_min (nullable minutes from midnight), missing_start, missing_end and duplicate (binary integers, duplicate flags all repeated person-days), elapsed (nullable signed clock hours) and difference (nullable absolute gap from working_hours).
- forecasts records dept, period, target and Persistence, Linear and Forest predictions in INR. The model input lists exclude identifiers, period and targets.
