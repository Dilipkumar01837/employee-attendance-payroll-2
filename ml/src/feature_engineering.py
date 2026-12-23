import pandas as pd
import numpy as np
from .config import OUT

PAY = [
    "dept",
    "last_net",
    "prior_net",
    "mean3",
    "growth",
    "employee_count",
    "attendance_rate",
    "month_sin",
    "month_cos",
]
ATT = [
    "state",
    "start_min",
    "end_min",
    "working_hours",
    "missing_start",
    "missing_end",
    "duplicate",
    "elapsed",
    "difference",
]
CL = ["average_net", "attendance_rate", "mean_hours", "employee_count"]


def attendance_features(a):
    x = a[["state", "working_hours", "duplicate"]].copy()
    for k in ["start", "end"]:
        t = pd.to_datetime(a[k], format="%H:%M")
        x[k + "_min"] = t.dt.hour * 60 + t.dt.minute
        x["missing_" + k] = t.isna().astype(int)
    x["elapsed"] = (x.end_min - x.start_min) / 60
    x["difference"] = (x.elapsed - x.working_hours).abs()
    return x[ATT]


def history_features(h):
    h = h.sort_values(["dept", "month"]).copy()
    g = h.groupby("dept").net
    h["last_net"] = h.net
    h["prior_net"] = g.shift()
    h["mean3"] = g.transform(lambda s: s.rolling(3).mean())
    h["growth"] = g.pct_change(fill_method=None)
    target = pd.PeriodIndex(h.month, freq="M") + 1
    h["period"] = target.astype(str)
    h["month_sin"] = np.sin(target.month * 2 * np.pi / 12)
    h["month_cos"] = np.cos(target.month * 2 * np.pi / 12)
    return h


def prepare(e, a, l, p):
    OUT.mkdir(parents=True, exist_ok=True)
    a = a.copy()
    a["duplicate"] = a.duplicated(["person", "date"], keep=False).astype(int)
    x = attendance_features(a)
    x["review"] = a.record_id.map(l.set_index("record_id").review)
    x["period"] = a.date.str[:7]
    x["record_id"] = a.record_id
    # One observation per scheduled day. Use observed state, never the defect label.
    days = a.drop_duplicates(["person", "date"]).merge(
        e[["id", "dept"]], left_on="person", right_on="id"
    )
    days["month"] = days.date.str[:7]
    days["present"] = days.state.isin(["closed", "ongoing"])
    days["hours"] = days.working_hours.where(
        days.state.eq("closed") & days.working_hours.between(1, 14)
    )
    rates = days.groupby(["dept", "month"]).agg(
        attendance_rate=("present", "mean"), mean_hours=("hours", "mean")
    )
    h = (
        p.merge(e[["id", "dept"]], left_on="person", right_on="id")
        .groupby(["dept", "month"])
        .agg(
            net=("net", "sum"),
            employee_count=("person", "size"),
            average_net=("net", "mean"),
        )
        .join(rates)
        .reset_index()
    )
    z = history_features(h)
    z["target"] = z.groupby("dept").net.shift(-1)
    z = z.dropna(subset=["mean3", "target"])[PAY + ["period", "target"]]
    c = h.groupby("dept")[CL + ["net"]].mean()
    for name, df in [
        ("department_month", h),
        ("department_features", c.reset_index()),
        ("attendance_features", x),
        ("payroll_features", z),
    ]:
        df.to_csv(OUT / f"{name}.csv", index=False)
    return h, z, x, c
