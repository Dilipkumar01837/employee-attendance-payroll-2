# How to explain the experiments

## Payroll
One row represents one department at a forecast origin. January through March supply the first history, so April is the first target. There are 54 usable rows. April–August train the candidates, September–October select by smallest mean absolute error, November–December test the refitted model. At the December forecast origin, November actuals are known. This measures rolling one-step prediction, not a two-month forecast from October.

Persistence repeats the last total. Linear regression combines encoded department and numeric features. A 100-tree random forest averages decision trees. MAE measures rupees missed on average. RMSE weights large errors more heavily. R² compares squared errors with variation around the test mean. Compare MAE to persistence because department size can dominate R². Fixed headcounts, overlapping histories and a single year limit generalization.

## Attendance
The positive class is review. Use the same calendar cutoffs, including January–March for this task. Copies share the same date. Employees recur across months so the experiment measures later records, not new employees. No ID, defect event, review value or combined rule is fed to the estimators. Missing indicators and continuous timing discrepancies are observable signals. The simulator makes them unusually predictive.

The depth-seven tree and 60-tree forest of maximum depth ten compete on validation F1. A tie keeps the tree. Precision asks how many flags are injected defects. Recall asks how many injected defects were flagged. F1 is their harmonic mean. Confusion matrices use rows for actual and columns for predicted, valid first. Impurity importance is descriptive and can favor continuous features. Scores are uncalibrated. Overnight work and multiple legitimate shifts require a revised contract.

## Clustering
Use department mean employee pay, attendance, hours and headcount. Exclude total pay because it overlaps with pay and size. Median imputation and standardization give comparable scales. K-Means minimizes within-cluster squared distances over 30 starts. Inspect inertia for k from 1 to 5 and maximize mean silhouette for 2 to 5. Silhouette compares separation with within-group distance. A singleton and six total departments make the result fragile. Cluster IDs have no ranking.

## Artifacts
Each fitted ColumnTransformer uses training medians and numeric scaling, plus most-frequent imputation and one-hot encoding when a category is present. Supervised selection precedes refitting on training plus validation. The test months stay outside fitting. Clustering uses all six rows without predictive claims. See models/model_metadata.json for UTC run time, seed, version, feature order, estimator settings and metrics. Version 1.0.0 denotes this demonstration release. Retrain after dependency or schema changes.
