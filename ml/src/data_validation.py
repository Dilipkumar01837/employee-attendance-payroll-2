import pandas as pd
import numpy as np
from .config import RAW, DEPTS, STATES, REPORT


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def validate(e, a, l, p):
    for df, keys in [
        (e, ["id"]),
        (a, ["record_id"]),
        (l, ["record_id"]),
        (p, ["person", "month"]),
    ]:
        require(
            not df.empty
            and not df[keys].isna().any().any()
            and not df.duplicated(keys).any(),
            "Empty table or invalid primary key",
        )
    require(
        set(e.dept) == set(DEPTS) and e.active.eq(True).all(),
        "Unexpected employee attributes",
    )
    pd.to_datetime(e.joined, format="%Y-%m-%d")
    for df in [a, p]:
        require(set(df.person) == set(e.id), "Employee mismatch")
    require(
        set(a.record_id) == set(l.record_id)
        and set(l.review) == {0, 1}
        and (l.review == l.defect.ne("none")).all(),
        "Invalid targets",
    )
    require(a.state.isin(STATES).all(), "Unknown shift state")
    pd.to_datetime(a.date, format="%Y-%m-%d")
    pd.to_datetime(p.month, format="%Y-%m")
    for k in ["start", "end"]:
        require(
            a[k].dropna().str.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d").all(),
            "Invalid clock",
        )
    require(a.working_hours.dropna().between(0, 24).all(), "Invalid hours")
    money = p.drop(columns=["person", "month"]).to_numpy(dtype=float)
    require(
        np.isfinite(money).all()
        and (money >= 0).all()
        and (p.basic + p.housing + p.allowance == p.gross).all()
        and (p.gross - p.tax - p.pension == p.net).all(),
        "Invalid payroll",
    )
    require(
        set(zip(a.person, a.date.str[:7])) == set(zip(p.person, p.month)),
        "Missing employee month",
    )
    periods = sorted(p.month.unique())
    require(
        periods
        == pd.period_range(periods[0], periods[-1], freq="M").astype(str).tolist()
        and p.groupby("person").size().eq(len(periods)).all(),
        "Incomplete history",
    )


def read():
    frames = [
        pd.read_csv(RAW / f"{k}.csv")
        for k in ["employees", "attendance", "attendance_labels", "payroll"]
    ]
    validate(*frames)
    e, a, l, p = frames
    q1, q3 = p.net.quantile([0.25, 0.75])
    flags = (~p.net.between(q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1))).sum()
    REPORT.mkdir(exist_ok=True)
    (REPORT / "data_quality_report.md").write_text(
        f"""# Synthetic data quality

{len(e)} employees, {len(p)} statements and {len(a)} observed rows.
Keys, employee coverage, dates, labels and payroll arithmetic passed.
{a.duplicated(['person','date']).sum()} extra person-days. Both copies stay in classification.
{flags} net amounts outside the 1.5 IQR fences were retained for analysis.
Clock nulls include legitimate non-working states.

## Missing fields

{a.isna().sum().to_string()}

## Generator labels

{l.defect.value_counts().to_string()}

## Review proportions

{l.review.value_counts(normalize=True).to_string()}
""",
        encoding="utf8",
    )
    return frames
