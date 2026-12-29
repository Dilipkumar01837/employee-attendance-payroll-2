import json, pandas as pd
from .config import OUT, REPORT
from .inference import forecast_payroll, validate_attendance_record


def examples():
    h = pd.read_csv(OUT / "department_month.csv")
    rows = h[h.dept == "Engineering"].tail(3)[
        ["month", "net", "employee_count", "attendance_rate"]
    ]
    return dict(dept="Engineering", history=rows.to_dict("records")), dict(
        record_id="DEMO-1",
        date="2025-12-19",
        state="closed",
        start="09:00",
        end=None,
        working_hours=8.0,
        duplicate=False,
    )


def demo():
    p, a = examples()
    result = [
        {"input": p, "output": forecast_payroll(p)},
        {"input": a, "output": validate_attendance_record(a)},
    ]
    s = json.dumps(result, indent=2, allow_nan=False)
    (REPORT / "predictions.json").write_text(s)
    print(s)
