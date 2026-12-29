# Module boundaries

Ashwini M owns the generator, experiments, saved pipelines and advisory functions. The official repository was cloned from main at ec5a28a. The separate frontend branch at 009a2b1 supplied conventions only. No team dataset, backend schema or develop branch was present at inspection.

1. data_generation builds a latent schedule and monthly ledger, then introduces clock errors. Its writer regenerates only synthetic development paths.
2. data_validation checks keys, types, coverage and payroll arithmetic. feature_engineering creates analysis tables with pandas. A full 2025 summary is used only for clustering and EDA.
3. train_all fits the estimators and records configuration, versions and metrics. visualization writes PNGs. evaluation renders the comparison from measured results.
4. services exposes the two functions. Shared transformations in src keep clock and history calculations consistent. No database, network call or model training occurs during inference.

When Varshini delivers a dictionary, compare names, units, leave rules, working calendars and label provenance first. Use a separate adapter for approved fictional records. Rebuild partitions and retrain before integration. Never place employee records in this demonstration folder.
