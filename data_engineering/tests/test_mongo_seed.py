"""Offline seeding tests using an in-memory stand-in, with no database connection."""
import contextlib
import io
import tempfile
import unittest
from pathlib import Path

import pandas as pd
from bson import BSON
from pymongo.errors import BulkWriteError

from data_engineering import mongo, pipeline


class FakeCollection:
    def __init__(self, key):
        self.key = key
        self.documents = {}
        self.find_calls = []
        self.insert_calls = []

    def find(self, query, projection):
        assert projection == {"_id": 0}
        keys = query[self.key]["$in"]
        self.find_calls.append(keys)
        return [self.documents[k].copy() for k in keys if k in self.documents]

    def insert_many(self, rows, ordered=True):
        assert ordered
        self.insert_calls.append([row.copy() for row in rows])
        for row in rows:
            if row[self.key] in self.documents:
                raise BulkWriteError({"writeErrors": [{"code": 11000}]})
            self.documents[row[self.key]] = row.copy()


def database():
    return {name: FakeCollection("record_id" if name == "attendance" else "id")
            for name in mongo.REQUIRED}


def tables(count):
    result = {name: pd.DataFrame() for name in mongo.REQUIRED}
    result["users"] = pd.DataFrame([{"id": f"U{i}", "email": f"u{i}@example.test"} for i in range(count)])
    return result


def seed(db, frames, **kwargs):
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        mongo.insert_missing(db, frames, **kwargs)
    return output.getvalue()


class MongoSeedTests(unittest.TestCase):
    def test_fresh_insertion_and_progress(self):
        db = database()
        output = seed(db, tables(3), batch_size=2)
        self.assertEqual(len(db["users"].documents), 3)
        self.assertIn("users: processed=2/3 inserted=2 skipped=0", output)
        self.assertIn("users: processed=3/3 inserted=3 skipped=0", output)

    def test_identical_rerun_skips_all(self):
        db, frames = database(), tables(4)
        seed(db, frames, batch_size=2)
        before = len(db["users"].insert_calls)
        output = seed(db, frames, batch_size=2)
        self.assertEqual(len(db["users"].insert_calls), before)
        self.assertIn("processed=4/4 inserted=0 skipped=4", output)

    def test_partially_completed_seed_resumes(self):
        db, frames = database(), tables(5)
        original = frames["users"].iloc[:2].to_dict("records")
        db["users"].documents.update({row["id"]: row.copy() for row in original})
        output = seed(db, frames, batch_size=3)
        self.assertEqual(len(db["users"].documents), 5)
        self.assertEqual(db["users"].documents["U0"], original[0])
        self.assertIn("processed=5/5 inserted=3 skipped=2", output)

    def test_conflict_raises_without_overwrite(self):
        db, frames = database(), tables(3)
        existing = {"id": "U1", "email": "different@example.test"}
        db["users"].documents["U1"] = existing.copy()
        with self.assertRaisesRegex(ValueError, "conflicting.*users.*U1"):
            seed(db, frames)
        self.assertEqual(db["users"].documents, {"U1": existing})

    def test_lookup_and_insert_are_batched(self):
        db = database()
        seed(db, tables(2001))
        self.assertEqual([len(batch) for batch in db["users"].find_calls], [1000, 1000, 1])
        self.assertEqual([len(batch) for batch in db["users"].insert_calls], [1000, 1000, 1])

    def test_conflicting_duplicates_in_input_raise(self):
        db, frames = database(), tables(2)
        frames["users"].loc[1, "id"] = "U0"
        with self.assertRaisesRegex(ValueError, "conflicting.*users.*U0"):
            seed(db, frames)
        self.assertEqual(db["users"].documents, {})

    def test_attendance_uses_record_id_and_normalizes_nulls(self):
        db, frames = database(), tables(0)
        frames["attendance"] = pd.DataFrame([{"record_id": "R1", "person": "P1", "start": None}])
        seed(db, frames)
        output = seed(db, frames)
        self.assertIsNone(db["attendance"].documents["R1"]["start"])
        self.assertIn("attendance: processed=1/1 inserted=0 skipped=1", output)

    def test_unique_index_conflict_is_explicit(self):
        db = database()
        def conflict(rows, ordered):
            raise BulkWriteError({"writeErrors": [{"code": 11000}]})
        db["users"].insert_many = conflict
        with self.assertRaisesRegex(ValueError, "conflicting unique key.*users"):
            seed(db, tables(1))

    def test_schema_aware_csv_preserves_all_string_fields_and_numeric_types(self):
        with tempfile.TemporaryDirectory() as path:
            clean = Path(path) / "clean"
            clean.mkdir()
            for name, schema in mongo.REQUIRED.items():
                row = {field: ("00042" if typ == "string" else True if typ == "bool" else 125)
                       for field, typ in schema.items()}
                if name == "attendance":
                    row.update(start="09:04", end=None, working_hours=8.5)
                pd.DataFrame([row]).to_csv(clean / f"{name}.csv", index=False)
            frames = pipeline.read_clean(path)
        db = database()
        seed(db, frames)
        for name in mongo.REQUIRED:
            row = next(iter(db[name].documents.values()))
            for field in mongo.string_fields(name) & row.keys() - {"start", "end"}:
                self.assertEqual(row[field], "00042", f"{name}.{field}")
                self.assertIsInstance(row[field], str)
        audit = next(iter(db["audit"].documents.values()))
        self.assertEqual(BSON.encode(audit).decode()["entity_id"], "00042")
        attendance = next(iter(db["attendance"].documents.values()))
        self.assertEqual(attendance["start"], "09:04")
        self.assertIsNone(attendance["end"])
        self.assertEqual(attendance["working_hours"], 8.5)
        self.assertIsInstance(attendance["working_hours"], float)
        payroll = next(iter(db["payroll"].documents.values()))
        self.assertIsInstance(payroll["net"], int)
        self.assertIsInstance(next(iter(db["users"].documents.values()))["active"], bool)

    def test_numeric_audit_entity_id_serializes_as_string_and_reruns(self):
        db, frames = database(), tables(0)
        frames["audit"] = pd.DataFrame([{"id": "A-001", "actor_id": "synthetic-generator",
                                         "action": "dataset_generated", "entity_type": "dataset",
                                         "entity_id": 42, "timestamp": "2025-01-01T00:00:00Z"}])
        seed(db, frames)
        row = db["audit"].documents["A-001"]
        self.assertEqual(BSON.encode(row).decode()["entity_id"], "42")
        self.assertIn("audit: processed=1/1 inserted=0 skipped=1", seed(db, frames))


if __name__ == "__main__":
    unittest.main()
