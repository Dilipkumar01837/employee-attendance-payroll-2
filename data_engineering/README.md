# Data engineering

This module generates fictional workforce data, runs Pandas validation and feature engineering, and loads operational data and reporting facts into separate schemas in one PostgreSQL development database. It does not implement application endpoints, payroll business rules or model training. See [FINAL_DATABASE_SETUP.md](FINAL_DATABASE_SETUP.md) for commands, integration and limitations, and [DATA_DICTIONARY.md](DATA_DICTIONARY.md) for fields and reporting semantics.

Python 3.11/3.12 is supported. The PostgreSQL database name must end in `_dev`. Set `POSTGRES_DSN` in the shell; `.env` is not loaded automatically. `postgres-load` creates schema objects and inserts both operational and reporting records without overwriting; a conflicting row aborts the load. Reconciliation checks the reporting aggregates against clean CSVs and the mirrored operational facts against reporting. Neither loading nor reconciliation synchronizes subsequent application writes: the backend needs an agreed refresh strategy.

The original generator is adapted from the ML branch but uses different identifiers and distributions. The CSV features and labelled raw observations remain unchanged. Re-running `generate` overwrites files in its output directory.
