# PostgreSQL database setup

This module uses one PostgreSQL development database with `workforce_operational` and `workforce_reporting` schemas. Execute the PowerShell commands from the repository root. Use fictional data only. The database name must end in `_dev`; `.env` files are not loaded automatically.

## Verified local results

The team reported a successful live run on PostgreSQL 14, `localhost:5433`, database `workforce_dev`:

- 15 automated tests passed, and all nine operational and reporting tables were created.
- Initial and repeated seed loads completed successfully. Operational counts: 180 users, 180 employees, 44,789 attendance records, 1,657 leaves, 2,160 payroll records and 1 audit record.
- All five reconciliation checks returned true; PostgreSQL CSV export completed successfully.

These results verify the reported local run. The separate rollback-only live constraint and repository test below has not yet been reported as run. Backend integration remains pending. Reporting tables do not automatically synchronize with operational updates; the backend and data owners must agree and implement a refresh strategy.

## Prerequisites and connection

Use Python 3.11 or 3.12 and PostgreSQL. The existing local server is PostgreSQL 14 on `localhost:5433`, with database `workforce_dev`. For another machine, install PostgreSQL using your team's approved installer, start the service, and create a dedicated database and login through an administrator. For example, in an administrator `psql` session, replace the placeholder password and execute:

```sql
CREATE ROLE workforce_dev_user LOGIN PASSWORD '<dev-password>';
CREATE DATABASE workforce_dev OWNER workforce_dev_user;
```

Do not recreate the existing `workforce_dev`. The login needs database connect and schema-creation rights and access to existing module objects. Set a connection string for your local account (URI-encode reserved characters in credentials):

```powershell
$env:POSTGRES_DSN = 'postgresql://<dev-user>:<dev-password>@localhost:5433/workforce_dev'
data_engineering/.venv311/Scripts/python -m pip install -r data_engineering/requirements.txt
data_engineering/.venv311/Scripts/python -m unittest discover -s data_engineering/tests -v
```

The requirements specify `numpy>=1.26,<3`, `pandas>=2.2,<3`, `psycopg[binary]>=3.1,<4`, `pytest>=8,<10`, and `pyspark>=3.5,<5`. For a new Python 3.11 environment first run `py -3.11 -m venv data_engineering/.venv311`.

For a potential shared development deployment, agree ownership, access and schema names with its administrator before use; provision a dedicated database ending `_dev`, least-privilege accounts, backup and TLS using the deployment's approved configuration. Set `POSTGRES_DSN` to its authorized connection string; do not commit credentials. The `_dev` suffix is a guard, not proof that a target is safe. No shared deployment has been verified.

## Generate, initialize and verify

`generate` combines synthetic generation and Pandas ETL, and overwrites files in the selected output directory. Skip it to reuse existing clean files, especially when resuming a load. `postgres-load` creates missing objects and loads both schemas. Existing objects are not migrated or validated against the expected definition; inspect and resolve any pre-existing schema differences first. Never use this procedure to reset or drop a database.

```powershell
# Only if a new dataset is needed:
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline generate --seed 42 --year 2025 --employees 180
# Initialize and seed operational and reporting tables:
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline postgres-load
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline postgres-reconcile
data_engineering/.venv311/Scripts/python -m data_engineering.pipeline postgres-export
```

The default directory is `data_engineering/output`; pass `--output <directory>` consistently for another dataset. Inspect `logs/run.json`, `logs/postgres_reconciliation.json`, rejected and duplicate files, and `exports/attendance_monthly.csv`, `payroll_monthly.csv` and `department_monthly.csv`. Reconciliation compares reporting groups to clean CSVs and compares mirrored employee, attendance and payroll fields across schemas. Additional records or application changes can cause a mismatch.

Loading inserts missing rows and skips identical existing rows. A changed row or unique-key conflict fails instead of overwriting. The combined load is transactional; after interruption rerun against the same dataset. Do not run concurrent seeders. Existing reports use a snapshot: operational updates are not propagated automatically, so agree a refresh design before connecting live workflows.

## Rollback-only live integration check

With `POSTGRES_DSN` set as above and the operational schema already initialized, run from the repository root:

```powershell
data_engineering/.venv311/Scripts/python -m data_engineering.live_postgres_check
```

The test inserts uniquely named temporary employee and attendance rows, exercises repository insert/get/list/update, and checks attendance uniqueness, an employee foreign key and payroll arithmetic. It rolls back its outer transaction even on failure, then verifies the inserted employee and attendance rows are absent using a fresh connection. It does not update or delete existing records. A successful run prints `PASS`; database access and permission errors or a failed assertion produce a nonzero exit. The `_dev` database guard still applies.

## Tables and contracts

`workforce_operational` contains `employees`, `users`, `attendance`, `leaves`, `payroll` and `audit`. Employee references use foreign keys, while audit `actor_id` may be a system identity. Primary keys are `id`, except attendance's `record_id`. Email and user employee IDs are unique; attendance `(person,date)` and payroll `(person,month)` are unique. Indexes cover department, attendance date, leave person/from, payroll month and audit entity/timestamp. Checks cover statuses, date shapes, attendance null patterns, nonnegative whole-INR payroll and arithmetic. The SQL checks are a baseline and do not reproduce every Pandas validation rule.

`workforce_reporting` retains the existing `employees`, `attendance` and `payroll` tables, indexes on attendance date and payroll month, and `attendance_monthly`, `payroll_monthly` and `department_monthly` views. Reporting dates are SQL dates; operational date, month and clock fields retain the CSV string contract. Reporting `scheduled_days` counts accepted rows, not a complete schedule; quarantined observations are excluded and can bias rates. See `operational.sql`, `reporting.sql` and `DATA_DICTIONARY.md` for exact definitions.

## PySpark

Java 21 and PySpark were previously verified in the existing environment. The code configures Spark `local[*]`; Windows may require additional Spark/Hadoop configuration. The comparison creates data in memory and requires more than 180 employees:

```powershell
java -version
data_engineering/.venv311/Scripts/python -m data_engineering.spark_compare --employees 1200 --seed 42 --year 2025
```

Results are written to `data_engineering/output/logs/spark_comparison.json`. The previous run reported 1,200 employees, 316,226 raw attendance records, `attendance_match=true` and `payroll_match=true`; it does not verify this database migration.

## FastAPI integration for Sanjhana

Use `data_engineering.postgres.connect(os.environ['POSTGRES_DSN'])` and `postgres.Repository(conn)`. The connection and outer transaction belong to the caller; close connections after use and use an appropriate pool or request-scoped connection. The synchronous repository supports `get(table, key)`, `list(table, query=None, limit=100, skip=0)`, `insert(table, document)` and `update(table, key, changes)` using exact-match dictionaries and parameterized values. `insert` returns the primary key; `update` returns the affected row count; `get` returns a dictionary or `None`. Use synchronous handlers or a thread pool to avoid blocking an async event loop. PostgreSQL `numeric` values can arrive as `Decimal`; serialize them deliberately. Unlike a MongoDB document query, this API supports equality filters on known columns only. It does not supply authentication, authorization, pagination totals, endpoint contracts or automatic reporting refresh.

The frontend's API routes are proposals. Preserve date strings, null clocks and opaque IDs; employee IDs from ML and this generator cannot be joined by suffix. The frontend and payroll-cloud handoffs require a decision on two-decimal INR, aggregate payroll field mapping, status and issued-identity snapshots; synthetic tables currently retain whole INR. ML needs three consecutive department months and fractional attendance rates, while its simulator and the reporting denominator differ. GenAI currently accepts supplied aggregates and is not wired to this database. Coordinate canonical identities, authorization, data ownership, reporting synchronization, and these contracts before production integration.

## Troubleshooting and verification scope

- Connection refused or authentication failure: check port 5433, service state, DSN credentials, database permissions and TLS settings where applicable. Set `POSTGRES_DSN` again in a new shell.
- Database name rejected: the connected database name must end in `_dev`.
- Missing clean CSVs: generate once or use `--output` for existing files. Generation overwrites its output.
- Conflicting rows or reconciliation failure: inspect the clean files and both schemas; the loader will not silently modify existing rows. Extra rows also make reconciliation fail. Resolve differences through an agreed migration process.
- Existing incompatible tables or views: `CREATE IF NOT EXISTS` does not migrate them; coordinate a non-destructive migration before loading. Application writes can make reporting copies stale.
- Spark failure: check Java and platform-specific Spark/Hadoop setup.

The reported live migration results are listed above. Historical Atlas and earlier reporting results describe the previous architecture; they do not establish backend integration or automatic synchronization.
