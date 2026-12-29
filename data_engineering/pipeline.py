"""Local synthetic pipeline and explicit development database commands."""
from __future__ import annotations

import argparse
import json
import logging
import os
from pathlib import Path

import pandas as pd

from . import etl, synthetic


def run(output, seed=42, employees=180, year=2025):
    path = Path(output)
    for sub in ["raw", "clean", "features", "rejected", "duplicates", "logs"]:
        (path / sub).mkdir(parents=True, exist_ok=True)
    data = synthetic.generate(seed, employees, year)
    clean, rejected, duplicates, features, counts = etl.process(data)
    for folder, tables in [("raw", data), ("clean", clean), ("features", features), ("rejected", rejected), ("duplicates", duplicates)]:
        for name, frame in tables.items():
            frame.to_csv(path / folder / f"{name}.csv", index=False)
    checks = reconcile(clean, counts)
    report = {"seed": seed, "employees_requested": employees, "year": year, "counts": counts, "checks": checks}
    (path / "logs" / "run.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    logging.info("ETL completed: %s", json.dumps(report))
    if not all(checks.values()):
        raise ValueError("reconciliation failed; see logs/run.json")
    return report


def reconcile(clean, counts):
    a, p, e = clean["attendance"], clean["payroll"], clean["employees"]
    h = p.merge(e[["id", "dept"]], left_on="person", right_on="id", validate="many_to_one")
    return {
        "rows_accounted": all(v["input"] == v["accepted"] + v["rejected"] + v["duplicates"] for v in counts.values()),
        "attendance_unique": not a.duplicated(["person", "date"]).any(),
        "payroll_unique": not p.duplicated(["person", "month"]).any(),
        "payroll_arithmetic": bool(((p.basic + p.housing + p.allowance == p.gross) & (p.gross - p.pension - p.tax == p.net)).all()),
        "payroll_aggregate": int(h.groupby("dept").net.sum().sum()) == int(p.net.sum()),
        "attendance_aggregate": int(a.groupby("state").size().sum()) == len(a),
    }


def read_clean(path):
    from .mongo import REQUIRED, string_fields
    base = Path(path) / "clean"
    # Preserve string identifiers at the CSV boundary, before inference can strip zeros.
    return {name: pd.read_csv(base / f"{name}.csv", dtype={field: str for field in string_fields(name)}, keep_default_na=True)
            for name in REQUIRED}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["generate", "mongo-seed", "postgres-load", "postgres-export", "postgres-reconcile"])
    parser.add_argument("--output", default="data_engineering/output")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--employees", type=int, default=180)
    parser.add_argument("--year", type=int, default=2025)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if args.action == "generate":
        run(args.output, args.seed, args.employees, args.year)
    elif args.action == "mongo-seed":
        from . import mongo
        client, db = mongo.connect(os.environ.get("MONGODB_URI"), os.environ.get("MONGODB_DATABASE"))
        try:
            mongo.setup(db)
            mongo.insert_missing(db, read_clean(args.output))
        finally:
            client.close()
    else:
        from . import postgres
        with postgres.connect(os.environ.get("POSTGRES_DSN")) as conn:
            if args.action == "postgres-load":
                postgres.setup(conn)
                postgres.load(conn, read_clean(args.output))
            elif args.action == "postgres-export":
                postgres.export(conn, Path(args.output) / "exports")
            else:
                report = postgres.reconcile(conn, read_clean(args.output))
                log = Path(args.output) / "logs" / "postgres_reconciliation.json"
                log.parent.mkdir(parents=True, exist_ok=True)
                log.write_text(json.dumps(report, indent=2), encoding="utf-8")
                print(json.dumps(report))
                if not all(report.values()):
                    raise ValueError("PostgreSQL reconciliation failed")


if __name__ == "__main__":
    main()
