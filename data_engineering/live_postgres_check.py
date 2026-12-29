"""Opt-in, rollback-only live PostgreSQL integration check; run as a module."""
import os
from uuid import uuid4

import psycopg

from . import postgres


def main():
    token = uuid4().hex
    employee_id = f"live-test-{token}"
    record_id = f"live-test-attendance-{token}"
    conn = postgres.connect(os.environ.get("POSTGRES_DSN"))
    repo = postgres.Repository(conn)
    try:
        # connect() has already started the outer transaction. Repository writes
        # use nested savepoints, so they cannot commit this outer transaction.
        if repo.get("employees", {"id": employee_id}) is not None:
            raise RuntimeError("Generated test ID already exists; no changes made")
        employee = {
            "id": employee_id, "name": "Rollback test", "email": f"{token}@example.test",
            "dept": "Test", "title": "Test", "role": "Employee",
            "joined": "2025-01-01", "active": True,
        }
        assert repo.insert("employees", employee) == employee_id
        assert repo.get("employees", {"id": employee_id}) == employee
        assert len(repo.list("employees", {"id": employee_id})) == 1
        assert repo.update("employees", {"id": employee_id}, {"dept": "Updated"}) == 1
        assert repo.get("employees", {"id": employee_id})["dept"] == "Updated"

        attendance = {"record_id": record_id, "person": employee_id, "date": "2025-01-02",
                      "state": "absent", "start": None, "end": None, "working_hours": None}
        repo.insert("attendance", attendance)
        try:
            repo.insert("attendance", {**attendance, "record_id": record_id + "-duplicate"})
        except psycopg.errors.UniqueViolation:
            pass
        else:
            raise AssertionError("Attendance person/date unique constraint was not enforced")

        try:
            repo.insert("attendance", {**attendance, "record_id": record_id + "-fk",
                                       "person": employee_id + "-missing"})
        except psycopg.errors.ForeignKeyViolation:
            pass
        else:
            raise AssertionError("Attendance employee foreign key was not enforced")

        try:
            repo.insert("payroll", {"id": f"live-test-payroll-{token}", "person": employee_id,
                                    "month": "2025-01", "basic": 100, "housing": 0,
                                    "allowance": 0, "gross": 101, "pension": 0,
                                    "tax": 0, "net": 101, "status": "Draft"})
        except psycopg.errors.CheckViolation:
            pass
        else:
            raise AssertionError("Payroll arithmetic check was not enforced")
    finally:
        # Roll back even if an assertion or constraint check fails.
        conn.rollback()
        conn.close()

    # A fresh connection confirms the uncommitted employee and dependent row
    # disappeared. No existing row was updated or deleted by this test.
    with postgres.connect(os.environ.get("POSTGRES_DSN")) as verify:
        assert postgres.Repository(verify).get("employees", {"id": employee_id}) is None
        assert postgres.Repository(verify).get("attendance", {"record_id": record_id}) is None
    print("PASS: repository operations, unique, foreign-key and check constraints, and rollback")


if __name__ == "__main__":
    main()
