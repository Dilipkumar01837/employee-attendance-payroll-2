"""Explicit, transactional reporting setup, insert-only load and CSV export."""
from pathlib import Path
import csv


def connect(dsn):
    if not dsn:
        raise ValueError("POSTGRES_DSN is required")
    import psycopg
    conn = psycopg.connect(dsn)
    try:
        name = conn.execute("SELECT current_database()").fetchone()[0]
        if not name.endswith("_dev"):
            raise ValueError("PostgreSQL database name must end in _dev")
        return conn
    except Exception:
        conn.close()
        raise


def setup(conn):
    name = conn.execute("SELECT current_database()").fetchone()[0]
    if not name.endswith("_dev"):
        raise ValueError("PostgreSQL database name must end in _dev")
    with conn.transaction():
        conn.execute(Path(__file__).with_name("reporting.sql").read_text(encoding="utf-8"))


def load(conn, tables):
    """Insert new keys only; conflict with changed data fails rather than overwrites."""
    definitions = [
        ("employees", ["id", "dept"], ["id"]),
        ("attendance", ["record_id", "person", "date", "state", "working_hours"], ["person", "date"]),
        ("payroll", ["id", "person", "month", "basic", "housing", "allowance", "gross", "pension", "tax", "net"], ["person", "month"]),
    ]
    with conn.transaction():
        with conn.cursor() as cur:
            for name, columns, keys in definitions:
                dbcolumns = ["work_date" if c == "date" else c for c in columns]
                sql = f"INSERT INTO workforce_reporting.{name} ({','.join(dbcolumns)}) VALUES ({','.join(['%s'] * len(columns))}) ON CONFLICT DO NOTHING"
                select = f"SELECT {','.join(dbcolumns)} FROM workforce_reporting.{name} WHERE " + " AND ".join(f"{('work_date' if k == 'date' else k)} = %s" for k in keys)
                for row in tables[name][columns].itertuples(index=False, name=None):
                    values = list(row)
                    if name == "payroll":
                        values[columns.index("month")] += "-01"
                    values = [None if _null(x) else x.item() if hasattr(x, "item") else x for x in values]
                    cur.execute(sql, values)
                    if cur.rowcount == 0:
                        cur.execute(select, [values[columns.index(k)] for k in keys])
                        existing = cur.fetchone()
                        def norm(x):
                            from decimal import Decimal
                            if hasattr(x, "isoformat"):
                                return str(x)
                            return Decimal(str(x)) if isinstance(x, (float, Decimal)) else x
                        if existing is None or tuple(map(norm, existing)) != tuple(map(norm, values)):
                            raise ValueError(f"conflicting existing {name} row: {tuple(values[columns.index(k)] for k in keys)}")


def export(conn, output):
    path = Path(output)
    path.mkdir(parents=True, exist_ok=True)
    for view in ["attendance_monthly", "payroll_monthly", "department_monthly"]:
        with conn.cursor() as cur:
            cur.execute(f"SELECT * FROM workforce_reporting.{view} ORDER BY dept, month")
            with (path / f"{view}.csv").open("w", newline="", encoding="utf-8") as file:
                writer = csv.writer(file)
                writer.writerow([column.name for column in cur.description])
                writer.writerows(cur)


def reconcile(conn, tables):
    """Compare SQL views to independently grouped accepted source rows."""
    e, a, p = tables["employees"], tables["attendance"], tables["payroll"]
    attendance = a.merge(e[["id", "dept"]], left_on="person", right_on="id", validate="many_to_one")
    attendance["month"] = attendance.date.str[:7]
    attendance["present"] = attendance.state.isin(["closed", "ongoing"]).astype(int)
    aa = attendance.groupby(["dept", "month"]).agg(scheduled_days=("person", "size"), present_days=("present", "sum"))
    payroll = p.merge(e[["id", "dept"]], left_on="person", right_on="id", validate="many_to_one")
    pp = payroll.groupby(["dept", "month"]).agg(employee_count=("person", "size"), gross=("gross", "sum"), net=("net", "sum"))
    def matches(view, expected, cols):
        rows = conn.execute(f"SELECT dept, month, {','.join(cols)} FROM workforce_reporting.{view}").fetchall()
        actual = {(r[0], str(r[1])[:7]): tuple(int(v) for v in r[2:]) for r in rows}
        wanted = {index: tuple(int(row[c]) for c in cols) for index, row in expected.iterrows()}
        return actual == wanted
    return {"attendance_match": matches("attendance_monthly", aa, ["scheduled_days", "present_days"]),
            "payroll_match": matches("payroll_monthly", pp, ["employee_count", "gross", "net"])}


def _null(value):
    import pandas as pd
    return bool(pd.isna(value))
