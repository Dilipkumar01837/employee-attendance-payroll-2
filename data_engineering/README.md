# WorkForce AI data engineering

This standalone development module generates fictional workforce data, validates and quarantines observed attendance, prepares ML features, and defines MongoDB and PostgreSQL integration. No application endpoints, model training, real payroll calculations, authentication or deployment are included. Data from this module is for demonstrations only.

The generator and feature conventions are an adaptation of **Ashwini M's** `feature/ml` `ml/src/data_generation.py`, `feature_engineering.py`, and `ml/data/data_dictionary.md`. The code here is independent: IDs, department allocation, wage calculation and precise random distributions differ, so identical seeds do **not** reproduce Ashwini's rows. Her module remains the owner of model training and inference. Coordinate before choosing one canonical generator or retraining models.

## Setup

From the repository root, use Python 3.11 or 3.12. The following uses Python 3.11 and the `.venv311` environment:

```powershell
py -3.11 -m venv data_engineering/.venv311
data_engineering/.venv311/Scripts/python -m pip install -r data_engineering/requirements.txt
data_engineering/.venv311/Scripts/python -m unittest discover -s data_engineering/tests -v
```

For a new dataset only, run `data_engineering/.venv311/Scripts/python -m data_engineering.pipeline generate`. The module does not automatically load `.env`. It generates 180 employees and a full 2025 weekday calendar by default. `--seed`, `--year`, `--employees` and `--output` change these. Re-running `generate` **overwrites files in the chosen output directory**; reuse existing output when resuming a seed. Generated files in the documented output paths, reports, environment files and virtual environments under this module are ignored by Git. Do not use this generator for real employee data.

Outputs under `data_engineering/output/`:

- `raw/`: source tables, including the separate observed attendance and its labels.
- `clean/`: validated canonical operational tables. Defective observations are quarantined, not reconstructed.
- `rejected/` and `duplicates/`: original fields, source row numbers and a reason. Accepted + rejected + duplicates = input for every table.
- `features/`: attendance classification observations, payroll regression features, department-month aggregates and clustering features. Clock nulls are retained for the ML model pipeline's imputation.
- `logs/run.json`: run parameters, counts and reconciliation checks. Console logging includes the same summary. Failed validation of an entire input schema raises an error rather than producing a partial load.

## Database setup and commands

Use **dedicated development databases**, never production. MongoDB may be local or an authorized Atlas development deployment; PostgreSQL may be local. Create a PostgreSQL database whose name ends in `_dev` using your administration process. MongoDB setup creates missing collections and indexes; it refuses to modify a collection with a different validator. PostgreSQL setup creates a dedicated `workforce_reporting` schema and its tables and views. Neither loader drops or truncates data. Setup requires normal collection/schema creation privileges.

Set environment variables in your shell; see `.env.example` for names. Use locally configured credentials or operating-system authentication, and keep actual connection strings out of version control. MongoDB's `MONGODB_DATABASE` must end in `_dev`, as must the database named by the PostgreSQL connection. Then, from the repository root:

```powershell
$env:MONGODB_URI = '<development MongoDB connection string>'
$env:MONGODB_DATABASE = 'workforce_dev'
$env:POSTGRES_DSN = '<local PostgreSQL connection string for workforce_dev>'
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline mongo-seed
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline postgres-load
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline postgres-reconcile
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline postgres-export
```

Loaders insert missing records and refuse conflicting existing rows; they never update existing data. MongoDB reads and inserts up to 1,000 records per batch, printing cumulative processed, inserted and skipped counts for each collection. Identical existing records are skipped, so the same command resumes an interrupted seed. Unique indexes may also reject a collision on another natural key. PostgreSQL loading is transactional. MongoDB loading is not a multi-collection transaction: a failure can leave a partial insert, including part of a batch, and a subsequent identical run can resume. Do not run concurrent seeders or modify the collection during seeding. PostgreSQL reconciliation compares all reporting-view groups to the clean output, so additional records in the development schema make the comparison fail. Exports are written to `output/exports/`; the PostgreSQL reconciliation result is in `output/logs/`.

## Spark comparison

PySpark requires a compatible Java runtime and a working local Spark installation; Windows can require additional local Spark/Hadoop setup. Consult your team's supported environment before installing system components. From the repository root:

```powershell
data_engineering/.venv311/Scripts/python -m data_engineering.spark_compare --employees 1200 --seed 42
```

This regenerates a larger dataset in memory, processes it through the same ETL, and compares exact department/month attendance counts and payroll counts, gross and net sums between pandas and Spark. It writes `output/logs/spark_comparison.json` and raises an error on a mismatch. Spark evidence is produced only by a successful actual run.

## Integration handoff

- **Backend:** `mongo.connect(uri, database)` returns `(client, db)`; close the client on application shutdown. `mongo.Repository(db)` supplies synchronous `get`, `list`, `insert` and `update` methods. FastAPI must manage blocking operations appropriately and own authentication, authorization, request validation, error handling and cross-collection referential integrity. MongoDB validators and unique indexes are a baseline, not a substitute for application rules. Dates and month keys are ISO strings; null clocks are explicit. No password hashes are generated.
- **ML:** `attendance_features.csv` includes labelled raw observations, even when an observation is quarantined operationally. Fields include `record_id`, `state`, `working_hours`, `start_min`, `end_min`, `missing_start`, `missing_end`, `duplicate`, `elapsed`, `difference`, `period` and `review`. The duplicate flag marks all repeated person-days. `payroll_features.csv` uses Ashwini's regression field names; `department_features.csv` uses her clustering input names. Our department aggregates use validated canonical attendance, so they can differ from the ML branch's first-observation policy. Agree the source, calendar and null handling and retrain before integration; labels are synthetic and must not be predictive inputs.
- **Analytics:** query `workforce_reporting.attendance_monthly`, `payroll_monthly` and `department_monthly` or use the CSV exports. Payroll is whole fictional INR. Attendance rate is accepted closed/ongoing rows divided by all accepted person-days, including leave and absence. Quarantined observations are excluded from both numerator and denominator, and the reporting `scheduled_days` count is therefore not a complete independent schedule. This can bias rates and hide scheduled days. For example, excluding present shifts lowers the rate compared with including those shifts as present when non-present days exist. Consult `run.json` and the rejected-row reports alongside analytics; agree a correction and denominator policy before real use. Reporting semantics have not been changed.
- **Payroll and frontend:** `person`, `date`, `month`, `dept`, `start` and `end` match the proposed handoff vocabulary; frontend statuses and issued-identity snapshots require backend mapping. Synthetic payroll formulas are arbitrary and have no statutory or business meaning.

See [data dictionary](DATA_DICTIONARY.md) for field meanings and limitations. Database schemas and integrations require a real local integration run before they can be considered verified.
