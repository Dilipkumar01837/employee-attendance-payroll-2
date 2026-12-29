# WorkForce AI | Machine Learning and Predictions

Ashwini M owns the department forecast, attendance review model and exploratory department analysis. This module runs independently of FastAPI and the database. It uses Python 3.12, pandas, NumPy, scikit-learn, Matplotlib and Joblib. All data is fictional. Never use these outputs to determine individual pay, eligibility or disciplinary action.

## Start in VS Code on Windows

Open the ml folder. Install the Microsoft Python extension and optionally Jupyter. In PowerShell check `py -0p`. If the Python launcher or 3.12 is missing, install the 64-bit Python 3.12 Windows installer from [Python.org](https://www.python.org/downloads/windows/) with the launcher and Add Python to PATH selected, then reopen VS Code. Alternatively run `winget install -e --id Python.Python.3.12`. Use the latest supported security build available to you.

This delivered working copy already has a local environment. Select .venv/Scripts/python.exe through Python: Select Interpreter. From a fresh clone run these commands in ml.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m pip install -r requirements-dev.txt
python run_all.py
```

The dev file includes runtime dependencies, pytest and the notebook kernel. It is sufficient on its own. If activation is blocked, substitute `.\.venv\Scripts\python.exe` for python. Recreate the environment after moving the folder. The one-command workflow regenerates the synthetic CSVs, fits and evaluates all candidates, saves the pipelines, refreshes reports, executes both services and runs pytest.

## Individual steps

```powershell
python scripts/generate_data.py
python scripts/analyze_data.py
python scripts/train_models.py
python scripts/evaluate_models.py
python scripts/run_predictions.py
python -m pytest tests -v
```

Training includes analysis and computes validation and test metrics. evaluate_models.py regenerates the report from saved metrics. Rerun training after changing data. The notebooks provide optional interactive analysis after a full run.

## Where to look

| Folder | Purpose |
|---|---|
| data | [Dictionary](data/data_dictionary.md), raw synthetic tables, small samples and processed features |
| src | Generator, validation, feature engineering, pipelines, evaluation and inference |
| services | [Backend functions and schemas](docs/backend_integration.md) |
| scripts | Terminal entry points |
| models | payroll_pipeline.joblib, attendance_pipeline.joblib, clustering_pipeline.joblib and model_metadata.json |
| reports | evaluation_report.md, model_metrics.json, data_quality_report.md, predictions.json and 16 PNGs under visualizations |
| tests | Reproducibility, leakage, reload, validation and inference checks |
| notebooks | Four analyses for EDA, forecasting, record review and clustering |
| docs | [Architecture](docs/architecture.md), [models](docs/model_documentation.md) and [demo guide](docs/demonstration_guide.md) |

## Recorded demonstration run

Seed 42 generated 180 employees in six departments, 2,160 monthly statements and 47,433 observed attendance records in 2025. There were 46,980 scheduled person-days. Labels describe synthetic events, including 453 duplicate pairs. No project data was replaced.

| Forecast | Test MAE (INR) | RMSE (INR) | R² |
|---|---:|---:|---:|
| Previous month | 37,367.75 | 49,832.89 | 0.99369 |
| Linear regression | 17,255.25 | 23,319.92 | 0.99862 |
| Random forest | 35,906.58 | 46,860.81 | 0.99442 |

Linear regression won on validation MAE. Only twelve department totals were tested. Both tree classifiers reached precision, recall and F1 of 1.0 on 7,799 simulated rows, including 457 flagged records. The simpler decision tree won the validation tie. The defects are unusually separable. These results cannot establish real-world accuracy. K-Means selected three groups with silhouette 0.3243 across six departments.

Example outputs from scripts/run_predictions.py include Engineering's January 2026 forecast of INR 2,884,756.09 and DEMO-1 classified as requires_review with review_score 1.0. This score is uncalibrated. See reports/predictions.json for complete examples.

## Troubleshooting and contribution

If files are missing, run the full workflow. If imports fail, check the interpreter with `python -m pip check`. If Joblib reports incompatible versions, rebuild from the pinned dependencies. Load only trusted models. A Windows physical core warning from Joblib can be addressed in the current shell with `$env:LOKY_MAX_CPU_COUNT='2'`.

Generated CSVs, reports, binaries, caches and virtual environments are intentionally ignored. The repository tracks source and documentation. Do not add real records, credentials or .env. Review git status -sb and git diff origin/main --stat. Only after approval, push with `git push -u origin feature/ml`. Once the owner creates develop, fetch origin, inspect the diff against origin/develop and open a PR from feature/ml into develop. Do not create or push to the shared branches.
