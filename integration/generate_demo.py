"""Build an aggregate-only, fictional integration snapshot. No network or database access."""
from __future__ import annotations
import json, sys
from decimal import Decimal
from pathlib import Path
from datetime import date
import pandas as pd
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "modules/payroll-cloud"), str(ROOT / "modules/genai-analytics/backend")]
from data_engineering import synthetic, etl, pipeline
from payroll.calculator import calculate_payroll
from payslips.generator import generate_payslip
from analytics.aggregate_service import calculate_analytics
from ml.src import regression, classification, clustering
from ml.src.feature_engineering import PAY, ATT, CL, history_features

def build():
    raw = synthetic.generate(seed=42, employees=60, year=2025)
    clean, _, _, features, counts = etl.process(raw)
    checks = pipeline.reconcile(clean, counts)
    if not all(checks.values()):
        raise ValueError("ETL reconciliation failed")
    employees, attendance, ledger = (clean[k] for k in ("employees", "attendance", "payroll"))
    # The payroll calculator receives the ETL ledger's existing policy components.
    # No new deductions are invented; no salary is issued.
    for p in ledger.itertuples(index=False):
        amount = calculate_payroll(int(p.basic), int(p.housing + p.allowance), int(p.pension + p.tax))
        if amount["gross_salary"] != Decimal(int(p.gross)) or amount["net_salary"] != Decimal(int(p.net)):
            raise ValueError(f"Payroll mismatch: {p.id}")
    first = ledger.iloc[0]
    name = employees.set_index("id").loc[first.person, "name"]
    slip = generate_payslip(first.person, name, first.month, int(first.basic), int(first.housing + first.allowance), int(first.pension + first.tax))
    assert Decimal(slip["net_salary"]) == Decimal(int(first.net))
    # Latest observed date, accepted records only; unknown is not absent.
    day = str(attendance.date.max())
    daily = attendance[attendance.date == day]
    present = int(daily.state.isin(["closed", "ongoing"]).sum())
    summary = calculate_analytics({
        "total_employees": int(len(employees)),
        "present_employees": present,
        "absent_employees": int(daily.state.eq("absent").sum()),
        "on_leave": int(daily.state.eq("leave").sum()),
        "attendance_percentage": round(100 * present / len(daily), 2) if len(daily) else None,
        "department_distribution": {str(k): int(v) for k,v in employees.groupby("dept").size().items()},
        "leave_distribution": {str(k): int(v) for k,v in clean["leaves"].groupby("kind").size().items()},
    })
    assert sum(summary["department_distribution"].values()) == len(employees)
    # Train teammate estimators on the ETL features, never join independent fictional IDs.
    pay_features = features["payroll_features"]
    att_features = features["attendance_features"].dropna(subset=["review"]).copy()
    att_features["review"] = att_features.review.astype(int)
    cluster_features = features["department_features"].set_index("dept")
    with threadpool_limits(limits=1):
        reg, reg_metrics, _, _ = regression.train(pay_features)
        clf, att_metrics = classification.train(att_features)
        _, cluster_metrics = clustering.train(cluster_features)
        history = features["department_month"]
        latest = history_features(history[history.dept == "Engineering"]).tail(1)
        forecast = float(reg.predict(latest[PAY])[0])
        sample = att_features[att_features.period == "2025-12"].iloc[0:1]
        review = bool(clf.predict(sample[ATT])[0])
    if not (forecast >= 0 and forecast < float("inf")):
        raise ValueError("Invalid synthetic forecast")
    selected = reg_metrics["selected"]
    selected_clf = att_metrics["selected"]
    result = {
        "dataset": {"seed": 42, "year": 2025, "employees": int(len(employees)), "date": day,
                    "acceptedDayRecords": int(len(daily)), "unobservedDayRecords": int(len(employees)-len(daily)),
                    "attendanceAccepted": int(len(attendance)), "attendanceRejected": int(counts["attendance_raw"]["rejected"]),
                    "attendanceDuplicates": int(counts["attendance_raw"]["duplicates"])},
        "analytics": summary,
        "payroll": {"reconciledStatements": int(len(ledger)), "gross": int(ledger.gross.sum()), "net": int(ledger.net.sum())},
        "ml": {"forecastPeriod": str(latest.period.iloc[0]), "department": "Engineering",
               "forecastINR": round(forecast, 2), "regressionModel": selected,
               "heldoutMAE": round(float(reg_metrics["test"][selected]["MAE"]), 2),
               "attendanceModel": selected_clf, "validationF1": round(float(att_metrics["validation_f1"][selected_clf]), 4),
               "sampleReviewFlag": review, "clusters": int(cluster_metrics["k"])},
        "notice": "Fictional 2025 data only. Advisory model outputs are not employment or payroll decisions."
    }
    return result

if __name__ == "__main__":
    result = build()
    # Fixed seed, no record IDs, names, timestamps or credentials included.
    out = ROOT / "frontend/src/integrationSnapshot.ts"
    out.write_text("// Generated by integration/generate_demo.py; fictional aggregates only.\nexport const integrationSnapshot = " + json.dumps(result, indent=2, allow_nan=False) + " as const\n", encoding="utf-8")
    print(json.dumps(result, indent=2, allow_nan=False))
