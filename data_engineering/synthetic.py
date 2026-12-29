"""Fictional data. Adapted from Ashwini M's feature/ml generator and dictionary.

The seed, departments, states, injected defects and payroll fields intentionally
follow that handoff. No dependency on the other branch is required.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

DEPARTMENTS = ["Engineering", "People", "Design", "Operations", "Marketing", "Finance"]


def generate(seed: int = 42, employees: int = 180, year: int = 2025) -> dict[str, pd.DataFrame]:
    if employees < 1 or not 1900 <= year <= 2200:
        raise ValueError("employees must be positive and year must be 1900-2200")
    rng = np.random.default_rng(seed)
    ids = [f"WF-{i:06d}" for i in range(101, 101 + employees)]
    dept = np.resize(DEPARTMENTS, employees)
    emp = pd.DataFrame({"id": ids, "name": [f"Fictional Employee {i}" for i in range(1, employees + 1)],
                        "email": [f"employee{i}@example.test" for i in range(1, employees + 1)],
                        "dept": dept, "title": "Team Member", "role": "Employee",
                        "joined": f"{year - 1}-01-01", "active": True})
    users = emp[["id", "email", "role", "active"]].rename(columns={"id": "employee_id"}).copy()
    users.insert(0, "id", "U-" + users.employee_id)
    dates = pd.bdate_range(f"{year}-01-01", f"{year}-12-31")
    a = pd.MultiIndex.from_product([ids, dates], names=["person", "date"]).to_frame(index=False)
    n = len(a)
    a["state"] = rng.choice(["closed", "leave", "absent"], size=n, p=[.94, .035, .025])
    start = rng.integers(510, 571, n)
    duration = rng.integers(450, 571, n)
    a["working_hours"] = np.where(a.state.eq("closed"), np.round(duration / 60, 2), np.nan)
    def clock(values):
        return pd.Series([f"{v // 60:02d}:{v % 60:02d}" for v in values], index=a.index)
    a["start"] = clock(start).where(a.state.eq("closed"))
    a["end"] = clock(start + duration).where(a.state.eq("closed"))
    a["date"] = a.date.dt.strftime("%Y-%m-%d")
    a["record_id"] = [f"R{i:09d}" for i in range(1, n + 1)]
    # Payroll is a fictional fixed-component ledger, not payroll business logic.
    months = pd.period_range(f"{year}-01", periods=12, freq="M").astype(str)
    payroll = pd.MultiIndex.from_product([ids, months], names=["person", "month"]).to_frame(index=False)
    wages = rng.integers(25000, 65001, employees)
    payroll["basic"] = np.repeat(wages, 12)
    payroll["housing"] = (payroll.basic * 40 // 100).astype(int)
    payroll["allowance"] = 2500
    payroll["gross"] = payroll.basic + payroll.housing + payroll.allowance
    payroll["pension"] = payroll.basic * 12 // 100
    payroll["tax"] = (payroll.gross - 40000).clip(lower=0) * 8 // 100
    payroll["net"] = payroll.gross - payroll.pension - payroll.tax
    payroll["id"] = payroll.person + "-" + payroll.month
    payroll["status"] = "Draft"
    leave = a.loc[a.state.eq("leave"), ["person", "date"]].copy()
    leave["id"] = [f"L{i:09d}" for i in range(1, len(leave) + 1)]
    leave["from"] = leave.date
    leave["to"] = leave.date
    leave["kind"] = "Casual"
    leave["reason"] = "Fictional leave"
    leave["status"] = "Approved"
    leave = leave.drop(columns="date")
    audit = pd.DataFrame({"id": ["A-001"], "actor_id": ["synthetic-generator"],
                          "action": ["dataset_generated"], "entity_type": ["dataset"],
                          "entity_id": [str(seed)], "timestamp": [f"{year}-01-01T00:00:00Z"]})
    raw = a.copy()
    defect = rng.choice(["none", "missing_in", "missing_out", "reversed", "short", "hours", "duplicate"],
                        n, p=[.94, .012, .012, .008, .008, .01, .01])
    defect[raw.state.ne("closed")] = "none"
    raw.loc[defect == "missing_in", "start"] = None
    raw.loc[defect == "missing_out", "end"] = None
    raw.loc[defect == "reversed", "end"] = clock(start - 30)[defect == "reversed"]
    raw.loc[defect == "short", "end"] = clock(start + 20)[defect == "short"]
    raw.loc[defect == "short", "working_hours"] = .33
    raw.loc[defect == "hours", "working_hours"] += 2
    raw["defect"] = defect
    copies = raw.loc[raw.defect.eq("duplicate")].copy()
    copies["record_id"] = [f"R{n+i:09d}" for i in range(1, len(copies) + 1)]
    raw = pd.concat([raw, copies], ignore_index=True)
    labels = raw[["record_id", "defect"]].copy()
    labels["review"] = labels.defect.ne("none").astype(int)
    return {"users": users, "employees": emp, "attendance_raw": raw.drop(columns="defect"),
            "attendance_labels": labels, "leaves": leave, "payroll": payroll, "audit": audit}
