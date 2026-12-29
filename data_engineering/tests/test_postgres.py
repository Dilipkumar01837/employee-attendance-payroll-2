import unittest
from contextlib import contextmanager
from decimal import Decimal
from unittest.mock import MagicMock, patch

from data_engineering import postgres


class RepositoryTests(unittest.TestCase):
    def setUp(self):
        self.conn = MagicMock()
        self.cur = self.conn.cursor.return_value.__enter__.return_value
        self.repo = postgres.Repository(self.conn)

    def test_parameterized_read_and_results(self):
        self.cur.fetchall.return_value = [("id1", "Name", "e@test", "Design", "Title", "Employee", "2025-01-01", True)]
        rows = self.repo.list("employees", {"id": "x' OR true --"}, limit=1)
        self.assertEqual(rows[0]["id"], "id1")
        args = self.cur.execute.call_args.args
        self.assertNotIn("OR true", args[0].as_string())
        self.assertEqual(args[1], ["x' OR true --", 1, 0])

    def test_insert_update_and_get(self):
        self.cur.fetchone.return_value = ("E1",)
        self.assertEqual(self.repo.insert("employees", {"id": "E1"}), "E1")
        self.assertEqual(self.cur.execute.call_args.args[1], ["E1"])
        self.cur.rowcount = 1
        self.assertEqual(self.repo.update("employees", {"id": "E1"}, {"dept": "Design"}), 1)
        self.assertEqual(self.cur.execute.call_args.args[1], ["Design", "E1"])
        self.cur.fetchall.return_value = []
        self.assertIsNone(self.repo.get("employees", {"id": "missing"}))
        self.assertEqual(self.conn.transaction.call_count, 2)

    def test_numeric_comparison(self):
        self.assertEqual(postgres._normalize(8.42), postgres._normalize(Decimal("8.42")))

    def test_operational_seed_idempotency_and_conflict(self):
        import pandas as pd
        from contextlib import nullcontext

        class Cursor:
            def __init__(self):
                self.rows = {}
                self.rowcount = 0
                self.selected = None
            def __enter__(self): return self
            def __exit__(self, *args): pass
            def execute(self, statement, params):
                query = statement.as_string()
                table = next(name for name in postgres.FIELDS if f'"workforce_operational"."{name}"' in query)
                if query.startswith("INSERT"):
                    key = (table, params[0])
                    self.rowcount = int(key not in self.rows)
                    if self.rowcount: self.rows[key] = tuple(params)
                else:
                    self.selected = self.rows.get((table, params[0]))
            def fetchone(self): return self.selected
        class Connection:
            def __init__(self): self.cur = Cursor()
            def transaction(self): return nullcontext()
            def cursor(self): return self.cur
        tables = {name: pd.DataFrame(columns=fields) for name, fields in postgres.FIELDS.items()}
        tables["employees"] = pd.DataFrame([dict(id="E1", name="A", email="a@test", dept="Design", title="T", role="Employee", joined="2025-01-01", active=True)])
        conn = Connection()
        postgres.load_operational(conn, tables)
        postgres.load_operational(conn, tables)
        self.assertEqual(len(conn.cur.rows), 1)
        tables["employees"].loc[0, "dept"] = "Finance"
        with self.assertRaisesRegex(ValueError, "conflicting existing employees"):
            postgres.load_operational(conn, tables)

    def test_combined_load_rolls_back_on_failure(self):
        class Transaction:
            def __enter__(self): return self
            def __exit__(self, kind, value, tb):
                self.failed = kind is not None
        transaction = Transaction()
        conn = MagicMock()
        conn.transaction.return_value = transaction
        with patch.object(postgres, "load_operational"), patch.object(postgres, "load", side_effect=ValueError("conflict")):
            with self.assertRaises(ValueError):
                postgres.load_all(conn, {})
        self.assertTrue(transaction.failed)


if __name__ == "__main__":
    unittest.main()
