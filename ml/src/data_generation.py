"""Generate a clean latent ledger, then corrupt only the observed clock records."""

import pandas as pd
import numpy as np
from .config import DEPTS, RAW, SAMPLE, SEED


def generate(seed=SEED):
    rng = np.random.default_rng(seed)
    dept = np.repeat(DEPTS, [42, 19, 24, 45, 28, 22])
    ids = [f"WF-{i}" for i in range(101, 281)]
    emp = pd.DataFrame(dict(id=ids, dept=dept, joined="2024-01-01", active=True))
    dates = pd.bdate_range("2025-01-01", "2025-12-31")
    a = pd.MultiIndex.from_product([ids, dates], names=["person", "date"]).to_frame(
        index=False
    )
    n = len(a)
    index = np.repeat([DEPTS.index(d) for d in dept], len(dates))
    u = rng.random(n)
    a["state"] = np.select(
        [
            u < 0.035,
            u < 0.035 + np.take([0.018, 0.023, 0.02, 0.05, 0.035, 0.014], index),
        ],
        ["leave", "absent"],
        "closed",
    )
    a.loc[
        (a.date.isin(pd.Series(dates).groupby(dates.month).max()))
        & (a.person.isin(ids[:5])),
        "state",
    ] = "ongoing"
    start = rng.normal(540, 22, n).round().astype(int)
    duration = (
        rng.normal(np.take([510, 477, 489, 495, 485, 501], index), 33)
        .round()
        .clip(360, 630)
        .astype(int)
    )
    a["working_hours"] = np.where(a.state == "closed", duration / 60, np.nan).round(2)
    g = a.assign(
        month=a.date.dt.strftime("%Y-%m"),
        unpaid=a.state == "absent",
        ot=(a.working_hours - 8).clip(lower=0),
    ).groupby(["person", "month"])
    p = g.agg(
        days=("state", "size"), absent=("unpaid", "sum"), extra=("ot", "sum")
    ).reset_index()
    base = np.repeat(
        rng.normal(
            np.repeat(
                [55000, 37000, 44000, 30000, 39000, 51000], [42, 19, 24, 45, 28, 22]
            ),
            4500,
        )
        .clip(19000)
        .round(),
        12,
    )
    m = p.month.str[-2:].astype(int)
    p["basic"] = (
        (base * (1 + 0.003 * (m - 1)) * (1 - p.absent / p.days)).round().astype(int)
    )
    p["housing"] = (0.4 * p.basic).round().astype(int)
    p["allowance"] = (
        (2500 + 130 * p.extra + 2000 * m.isin([3, 6, 9, 12])).round().astype(int)
    )
    p["gross"] = p.basic + p.housing + p.allowance
    p["pension"] = (0.12 * p.basic).round().astype(int)
    p["tax"] = (0.08 * (p.gross - 40000).clip(lower=0)).round().astype(int)
    p["net"] = p.gross - p.tax - p.pension
    p = p.drop(columns=["days", "absent", "extra"])
    end = start + duration
    defect = rng.choice(
        [
            "none",
            "missing_in",
            "missing_out",
            "reversed",
            "short",
            "hours",
            "duplicate",
        ],
        n,
        p=[0.94, 0.012, 0.012, 0.008, 0.008, 0.01, 0.01],
    )
    defect[a.state != "closed"] = "none"
    end[defect == "reversed"] = start[defect == "reversed"] - 30
    end[defect == "short"] = start[defect == "short"] + 20
    a.loc[defect == "short", "working_hours"] = 0.33
    a.loc[defect == "hours", "working_hours"] += 2

    def clock(t):
        return [f"{v//60:02}:{v%60:02}" for v in t]

    a["start"] = clock(start)
    a["end"] = clock(end)
    a.loc[~a.state.isin(["closed", "ongoing"]) | (defect == "missing_in"), "start"] = (
        None
    )
    a.loc[(a.state != "closed") | (defect == "missing_out"), "end"] = None
    a["defect"] = defect
    a = pd.concat([a, a[defect == "duplicate"]], ignore_index=True)
    a["date"] = a.date.dt.strftime("%Y-%m-%d")
    a["record_id"] = "R" + (a.index + 1).astype(str)
    labels = a[["record_id", "defect"]].copy()
    labels["review"] = (labels.defect != "none").astype(int)
    return dict(
        employees=emp,
        attendance=a.drop(columns="defect"),
        attendance_labels=labels,
        payroll=p,
    )


def write():
    for folder in [RAW, SAMPLE]:
        folder.mkdir(parents=True, exist_ok=True)
    for name, df in generate().items():
        df.to_csv(RAW / f"{name}.csv", index=False)
        df.head(10).to_csv(SAMPLE / f"{name}.csv", index=False)
        print(name, len(df))
    (RAW / "seed.txt").write_text(str(SEED))
