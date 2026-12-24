"""Validate observed rows, quarantine defects and produce ML/reporting extracts."""
from __future__ import annotations

import numpy as np
import pandas as pd

REQUIRED = {
    "users": ["id", "employee_id", "email", "role", "active"],
    "employees": ["id", "name", "email", "dept", "title", "role", "joined", "active"],
    "attendance_raw": ["record_id", "person", "date", "state", "start", "end", "working_hours"],
    "attendance_labels": ["record_id", "defect", "review"],
    "leaves": ["id", "person", "from", "to", "kind", "reason", "status"],
    "payroll": ["id", "person", "month", "basic", "housing", "allowance", "gross", "pension", "tax", "net", "status"],
    "audit": ["id", "actor_id", "action", "entity_type", "entity_id", "timestamp"],
}
KEYS = {"users": ["id"], "employees": ["id"], "attendance_raw": ["record_id"],
        "attendance_labels": ["record_id"], "leaves": ["id"],
        "payroll": ["person", "month"], "audit": ["id"]}


def _minutes(series):
    value = pd.to_datetime(series, format="%H:%M", errors="coerce")
    return value.dt.hour * 60 + value.dt.minute


def process(data: dict[str, pd.DataFrame]):
    """Return clean tables, rejected rows, duplicate rows, features and counts.

    Attendance survivor selection is first valid input row per person/day. No
    synthetic label is used to decide whether a record is valid.
    """
    clean, rejected, duplicates, counts = {}, {}, {}, {}
    for name in ["employees", "users", "attendance_raw", "attendance_labels", "leaves", "payroll", "audit"]:
        cols = REQUIRED[name]
        if name not in data or set(cols) - set(data[name].columns):
            raise ValueError(f"{name}: missing table or required columns")
        df = data[name].copy().reset_index(drop=True)
        df.insert(0, "_source_row", np.arange(1, len(df) + 1))
        for col in df.select_dtypes(include="object"):
            df[col] = df[col].map(lambda x: x.strip() if isinstance(x, str) else x).replace("", np.nan)
        nonnull = [x for x in cols if not (name == "attendance_raw" and x in ["start", "end", "working_hours"])]
        reason = pd.Series("", index=df.index, dtype="object")
        def mark(mask, text):
            reason.loc[mask.fillna(True) & reason.eq("")] = text
        mark(df[nonnull].isna().any(axis=1), "missing required field")
        if name in ["attendance_raw", "payroll", "leaves"]:
            mark(~df.person.isin(clean["employees"].id), "unknown employee")
        if name == "users":
            mark(~df.employee_id.isin(clean["employees"].id), "unknown employee")
        if name == "employees":
            mark(pd.to_datetime(df.joined, format="%Y-%m-%d", errors="coerce").isna(), "invalid joined date")
        if name in ["users", "employees"]:
            mark(~df.email.astype(str).str.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+"), "invalid email")
            mark(~df.active.isin([True, False]), "invalid active flag")
        if name == "attendance_raw":
            mark(pd.to_datetime(df.date, format="%Y-%m-%d", errors="coerce").isna(), "invalid date")
            mark(~df.state.isin(["closed", "ongoing", "leave", "absent"]), "invalid state")
            start, end = _minutes(df.start), _minutes(df.end)
            hours = pd.to_numeric(df.working_hours, errors="coerce")
            closed, ongoing = df.state.eq("closed"), df.state.eq("ongoing")
            mark(closed & (start.isna() | end.isna() | hours.isna()), "missing closed shift data")
            mark(closed & ((end <= start) | (hours < 1) | (hours > 14)), "invalid shift duration")
            mark(closed & ((hours - (end - start) / 60).abs() > .02), "hours do not match clocks")
            mark(ongoing & (start.isna() | df.end.notna() | df.working_hours.notna()), "invalid ongoing shift")
            mark(df.state.isin(["leave", "absent"]) & (df.start.notna() | df.end.notna() | df.working_hours.notna()), "non-working shift has clocks")
            df["working_hours"] = hours
        if name == "leaves":
            start = pd.to_datetime(df["from"], format="%Y-%m-%d", errors="coerce")
            end = pd.to_datetime(df["to"], format="%Y-%m-%d", errors="coerce")
            mark(start.isna() | end.isna() | (start > end), "invalid leave dates")
            mark(~df.status.isin(["Pending", "Approved", "Rejected", "Cancelled"]), "invalid leave status")
        if name == "payroll":
            mark(~df.month.astype(str).str.fullmatch(r"\d{4}-(0[1-9]|1[0-2])"), "invalid payroll month")
            mark(~df.status.isin(["Draft", "Reviewed", "Approved"]), "invalid payroll status")
            amounts = ["basic", "housing", "allowance", "gross", "pension", "tax", "net"]
            for col in amounts:
                df[col] = pd.to_numeric(df[col], errors="coerce")
            mark(df[amounts].isna().any(axis=1) | (df[amounts] < 0).any(axis=1) | df[amounts].mod(1).ne(0).any(axis=1), "invalid integer INR amount")
            mark((df.basic + df.housing + df.allowance != df.gross) | (df.gross - df.pension - df.tax != df.net), "payroll arithmetic mismatch")
        if name == "attendance_labels":
            mark(~df.defect.isin(["none", "missing_in", "missing_out", "reversed", "short", "hours", "duplicate"]) | ~df.review.isin([0, 1]) | (df.review != df.defect.ne("none").astype(int)), "invalid label")
            mark(~df.record_id.isin(data["attendance_raw"].record_id), "unknown attendance record")
        bad = reason.ne("")
        rejected[name] = df.loc[bad].assign(rejection_reason=reason[bad])
        valid = df.loc[~bad].copy()
        duplicate = valid.duplicated(KEYS[name], keep="first")
        if name in ["users", "employees"]:
            duplicate |= valid.duplicated(["email"], keep="first")
        if name == "users":
            duplicate |= valid.duplicated(["employee_id"], keep="first")
        if name == "payroll":
            duplicate |= valid.duplicated(["id"], keep="first")
        if name == "attendance_raw":
            duplicate |= valid.duplicated(["person", "date"], keep="first")
        duplicates[name] = valid.loc[duplicate].assign(duplicate_reason="duplicate key; first valid input row retained")
        clean[name] = valid.loc[~duplicate].drop(columns="_source_row").reset_index(drop=True)
        counts[name] = {"input": len(df), "accepted": len(clean[name]), "rejected": int(bad.sum()), "duplicates": int(duplicate.sum())}
    raw_features = data["attendance_raw"].dropna(subset=["record_id", "person", "date", "state"]).drop_duplicates("record_id")
    raw_features = raw_features[raw_features.person.isin(clean["employees"].id) & raw_features.state.isin(["closed", "ongoing", "leave", "absent"])].copy()
    features = make_features(raw_features, clean["attendance_labels"], clean["attendance_raw"], clean["employees"], clean["payroll"])
    clean["attendance"] = clean.pop("attendance_raw")
    return clean, rejected, duplicates, features, counts


def make_features(raw, labels, attendance, employees, payroll):
    # Classification features retain both copies and the deliberately defective observations.
    a = raw.copy()
    a["duplicate"] = a.duplicated(["person", "date"], keep=False).astype(int)
    x = a[["record_id", "state", "working_hours", "duplicate"]].copy()
    for field in ["start", "end"]:
        x[field + "_min"] = _minutes(a[field])
        x["missing_" + field] = x[field + "_min"].isna().astype(int)
    x["elapsed"] = (x.end_min - x.start_min) / 60
    x["difference"] = (x.elapsed - pd.to_numeric(x.working_hours, errors="coerce")).abs()
    x["period"] = a.date.astype(str).str[:7]
    x = x.merge(labels[["record_id", "review"]], on="record_id", how="left", validate="one_to_one")
    days = attendance.merge(employees[["id", "dept"]], left_on="person", right_on="id", validate="many_to_one")
    days["month"] = days.date.str[:7]
    days["present"] = days.state.isin(["closed", "ongoing"])
    days["hours"] = days.working_hours.where(days.state.eq("closed") & days.working_hours.between(1, 14))
    rates = days.groupby(["dept", "month"]).agg(attendance_rate=("present", "mean"), mean_hours=("hours", "mean"))
    pay = payroll.merge(employees[["id", "dept"]], left_on="person", right_on="id", validate="many_to_one")
    h = pay.groupby(["dept", "month"]).agg(net=("net", "sum"), employee_count=("person", "size"), average_net=("net", "mean")).join(rates).reset_index()
    h = h.sort_values(["dept", "month"])
    z = h.copy()
    g = z.groupby("dept").net
    z["last_net"], z["prior_net"] = z.net, g.shift()
    z["mean3"] = g.transform(lambda s: s.rolling(3).mean())
    z["growth"] = g.pct_change(fill_method=None)
    target_period = pd.PeriodIndex(z.month, freq="M") + 1
    z["period"] = target_period.astype(str)
    z["month_sin"] = np.sin(target_period.month * 2 * np.pi / 12)
    z["month_cos"] = np.cos(target_period.month * 2 * np.pi / 12)
    z["target"] = z.groupby("dept").net.shift(-1)
    z = z.dropna(subset=["mean3", "target"])[["dept", "last_net", "prior_net", "mean3", "growth", "employee_count", "attendance_rate", "month_sin", "month_cos", "period", "target"]]
    clusters = h.groupby("dept")[["average_net", "attendance_rate", "mean_hours", "employee_count", "net"]].mean().reset_index()
    return {"attendance_features": x, "department_month": h, "payroll_features": z, "department_features": clusters}
