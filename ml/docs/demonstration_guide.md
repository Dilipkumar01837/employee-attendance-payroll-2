# Five-minute demonstration

1. Show the branch with git status -sb. Open the dictionary and explain why payroll is calculated before injecting defects. Show reports/data_quality_report.md and distinguish duplicate pairs from extra rows.
2. Run python run_all.py. Show reports/visualizations/trends.png and forecast.png. Explain the first prediction uses three prior months. Compare MAE with repeating last month and inspect residual.png for underprediction.
3. Show matrix_Tree.png and importance.png. Explain the positive class and why perfect recognition of injected patterns is weak evidence for a different population.
4. Open inertia.png, silhouette.png and clusters.png. Identify the singleton in the evaluation report. Explain why grouping six departments is exploratory.
5. Run python scripts/run_predictions.py and show the returned month and review recommendation. Run python -m pytest tests -v. Capture the terminal summary, JSON and evaluation report as viva evidence.

If asked about leakage, demonstrate tests/test_regression.py changing future values and tests/test_preprocessing.py checking person-day overlap. If asked who owns final decisions, explain the software only recommends human review.
