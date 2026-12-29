import tempfile
import unittest
from pathlib import Path

import pandas as pd
from pandas.testing import assert_frame_equal

from data_engineering import etl, mongo, pipeline, synthetic


class DataPipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = synthetic.generate(seed=42, employees=12, year=2025)
        cls.clean, cls.rejected, cls.duplicates, cls.features, cls.counts = etl.process(cls.data)

    def test_reproducible_and_complete(self):
        other = synthetic.generate(seed=42, employees=12, year=2025)
        for name in self.data:
            assert_frame_equal(self.data[name], other[name])
        self.assertEqual(len(self.data["payroll"]), 12 * 12)
        self.assertEqual(self.data["payroll"].month.nunique(), 12)
        self.assertEqual(len(self.data["employees"]), 12)

    def test_reconciliation_and_accounting(self):
        self.assertTrue(all(pipeline.reconcile(self.clean, self.counts).values()))
        counts = self.counts["attendance_raw"]
        self.assertGreater(counts["rejected"], 0)
        self.assertGreater(counts["duplicates"], 0)
        self.assertEqual(counts["input"], counts["accepted"] + counts["rejected"] + counts["duplicates"])

    def test_observable_defects_and_raw_labels_preserved(self):
        raw, labels = self.data["attendance_raw"], self.data["attendance_labels"]
        self.assertEqual(len(raw), len(labels))
        self.assertEqual(len(raw), len(self.features["attendance_features"]))
        self.assertTrue(set(self.clean["attendance"].record_id).isdisjoint(set(self.rejected["attendance_raw"].record_id)))
        self.assertGreater(int(self.features["attendance_features"].duplicate.sum()), 0)
        self.assertEqual(len(self.clean["attendance"]), len(self.clean["attendance"].drop_duplicates(["person", "date"])))

    def test_schema_and_invalid_payroll_rejection(self):
        bad = {k: v.copy() for k, v in self.data.items()}
        bad["payroll"].loc[0, "net"] += 1
        clean, rejects, _, _, counts = etl.process(bad)
        self.assertEqual(counts["payroll"]["rejected"], 1)
        self.assertEqual(rejects["payroll"].iloc[0].rejection_reason, "payroll arithmetic mismatch")
        self.assertEqual(len(clean["payroll"]), len(bad["payroll"]) - 1)
        bad["employees"] = bad["employees"].drop(columns="dept")
        with self.assertRaises(ValueError):
            etl.process(bad)

    def test_duplicate_valid_attendance_and_null_semantics(self):
        bad = {k: v.copy() for k, v in self.data.items()}
        valid = self.clean["attendance"].query("state == 'closed'").iloc[0].copy()
        valid["record_id"] = "EXTRA-RECORD"
        bad["attendance_raw"] = pd.concat([bad["attendance_raw"], valid.to_frame().T], ignore_index=True)
        bad["attendance_labels"] = pd.concat([bad["attendance_labels"], pd.DataFrame([{"record_id": "EXTRA-RECORD", "defect": "none", "review": 0}])], ignore_index=True)
        _, _, dupes, _, _ = etl.process(bad)
        self.assertIn("EXTRA-RECORD", set(dupes["attendance_raw"].record_id))
        leave = self.clean["attendance"].query("state == 'leave'")
        self.assertTrue(leave.start.isna().all() and leave.end.isna().all())

    def test_feature_contract(self):
        self.assertTrue({"state", "start_min", "end_min", "working_hours", "missing_start", "missing_end", "duplicate", "elapsed", "difference", "review"}.issubset(self.features["attendance_features"].columns))
        self.assertTrue({"dept", "last_net", "prior_net", "mean3", "growth", "employee_count", "attendance_rate", "month_sin", "month_cos", "period", "target"}.issubset(self.features["payroll_features"].columns))
        self.assertEqual(len(self.features["department_month"]), 72)

    def test_output_artifacts(self):
        with tempfile.TemporaryDirectory() as path:
            result = pipeline.run(path, employees=3)
            self.assertTrue(all(result["checks"].values()))
            for relative in ["raw/attendance_raw.csv", "raw/attendance_labels.csv", "clean/attendance.csv", "features/payroll_features.csv", "rejected/attendance_raw.csv", "duplicates/attendance_raw.csv", "logs/run.json"]:
                self.assertTrue((Path(path) / relative).is_file())


class MongoContractTests(unittest.TestCase):
    def test_required_collections_and_unique_indexes(self):
        self.assertEqual(set(mongo.REQUIRED), {"users", "employees", "attendance", "leaves", "payroll", "audit"})
        self.assertIn(([("person", 1), ("date", 1)], True), mongo.INDEXES["attendance"])
        self.assertIn(([("person", 1), ("month", 1)], True), mongo.INDEXES["payroll"])
        for name in mongo.REQUIRED:
            self.assertEqual(set(mongo.validator(name)["$jsonSchema"]["required"]), set(mongo.REQUIRED[name]))


if __name__ == "__main__":
    unittest.main()
