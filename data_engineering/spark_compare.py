"""Compare equivalent pandas and Spark department/month aggregates locally."""
from __future__ import annotations
import argparse
import json
from pathlib import Path

import pandas as pd
from .synthetic import generate
from .etl import process


def compare(output, employees=1200, seed=42, year=2025):
    from pyspark.sql import SparkSession, functions as F
    if employees <= 180:
        raise ValueError("Spark comparison requires more than 180 employees")
    data = generate(seed, employees, year)
    clean, _, _, _, counts = process(data)
    e, a, p = clean["employees"], clean["attendance"], clean["payroll"]
    pa = a.merge(e[["id", "dept"]], left_on="person", right_on="id")
    pa["month"] = pa.date.str[:7]
    pa["present"] = pa.state.isin(["closed", "ongoing"]).astype(int)
    pa = pa.groupby(["dept", "month"], as_index=False).agg(days=("person", "size"), present=("present", "sum"))
    pp = p.merge(e[["id", "dept"]], left_on="person", right_on="id").groupby(["dept", "month"], as_index=False).agg(statements=("person", "size"), gross=("gross", "sum"), net=("net", "sum"))
    spark = SparkSession.builder.master("local[*]").appName("workforce-reconciliation").getOrCreate()
    try:
        se = spark.createDataFrame(e[["id", "dept"]])
        # Select non-null columns to avoid pandas/Arrow inference differences.
        sa = spark.createDataFrame(a[["person", "date", "state"]]).join(se, F.col("person") == F.col("id"))
        sa = sa.withColumn("month", F.substring("date", 1, 7)).groupBy("dept", "month").agg(F.count("*").alias("days"), F.sum(F.when(F.col("state").isin("closed", "ongoing"), 1).otherwise(0)).alias("present"))
        sp = spark.createDataFrame(p[["person", "month", "gross", "net"]]).join(se, F.col("person") == F.col("id"))
        sp = sp.groupBy("dept", "month").agg(F.count("*").alias("statements"), F.sum("gross").alias("gross"), F.sum("net").alias("net"))
        def check(left, right, metrics):
            result = left.merge(right.toPandas(), on=["dept", "month"], how="outer", suffixes=("_pandas", "_spark"), indicator=True)
            return bool(result._merge.eq("both").all() and all(result[f"{m}_pandas"].eq(result[f"{m}_spark"]).all() for m in metrics))
        report = {"seed": seed, "year": year, "employees": employees, "counts": counts,
                  "attendance_match": check(pa, sa, ["days", "present"]),
                  "payroll_match": check(pp, sp, ["statements", "gross", "net"])}
    finally:
        spark.stop()
    path = Path(output)
    path.mkdir(parents=True, exist_ok=True)
    (path / "spark_comparison.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    if not report["attendance_match"] or not report["payroll_match"]:
        raise ValueError("Pandas/Spark aggregates differ")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default="data_engineering/output/logs")
    parser.add_argument("--employees", type=int, default=1200)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--year", type=int, default=2025)
    args = parser.parse_args()
    print(json.dumps(compare(args.output, args.employees, args.seed, args.year), indent=2))
