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
        conn.execute(Path(__file__).with_name("operational.sql").read_text(encoding="utf-8-sig"))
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


# The order preserves employee foreign keys. Fields match the clean CSV contract.
FIELDS = {
    "employees": ("id", "name", "email", "dept", "title", "role", "joined", "active"),
    "users": ("id", "employee_id", "email", "role", "active"),
    "attendance": ("record_id", "person", "date", "state", "start", "end", "working_hours"),
    "leaves": ("id", "person", "from", "to", "kind", "reason", "status"),
    "payroll": ("id", "person", "month", "basic", "housing", "allowance", "gross", "pension", "tax", "net", "status"),
    "audit": ("id", "actor_id", "action", "entity_type", "entity_id", "timestamp"),
}
NUMERIC_FIELDS = {"working_hours", "basic", "housing", "allowance", "gross", "pension", "tax", "net"}


def string_fields(name):
    return set(FIELDS[name]) - NUMERIC_FIELDS - {"active"}


def _value(value):
    return None if _null(value) else value.item() if hasattr(value, "item") else value


class Repository:
    """Synchronous exact-match API. Caller owns connection and outer transaction."""
    def __init__(self, conn):
        self.conn = conn

    @staticmethod
    def _fields(table, values):
        if table not in FIELDS or not isinstance(values, dict) or not set(values).issubset(FIELDS[table]):
            raise ValueError("unknown table or fields")

    @staticmethod
    def _where(values):
        from psycopg import sql
        return sql.SQL(" AND ").join(sql.SQL("{} IS NOT DISTINCT FROM %s").format(sql.Identifier(k)) for k in values)

    def list(self, table, query=None, *, limit=100, skip=0):
        from psycopg import sql
        query = {} if query is None else query
        self._fields(table, query)
        if not 1 <= limit <= 1000 or skip < 0:
            raise ValueError("invalid pagination")
        statement = sql.SQL("SELECT {} FROM {}.{}").format(sql.SQL(", ").join(map(sql.Identifier, FIELDS[table])), sql.Identifier("workforce_operational"), sql.Identifier(table))
        if query:
            statement += sql.SQL(" WHERE ") + self._where(query)
        statement += sql.SQL(" ORDER BY {} LIMIT %s OFFSET %s").format(sql.Identifier(FIELDS[table][0]))
        with self.conn.cursor() as cur:
            cur.execute(statement, [*query.values(), limit, skip])
            return [dict(zip(FIELDS[table], row)) for row in cur.fetchall()]

    def get(self, table, key):
        if not key:
            raise ValueError("key is required")
        rows = self.list(table, key, limit=1)
        return rows[0] if rows else None

    def insert(self, table, document):
        from psycopg import sql
        self._fields(table, document)
        if not document:
            raise ValueError("document is required")
        statement = sql.SQL("INSERT INTO {}.{} ({}) VALUES ({}) RETURNING {}").format(
            sql.Identifier("workforce_operational"), sql.Identifier(table),
            sql.SQL(", ").join(map(sql.Identifier, document)),
            sql.SQL(", ").join(sql.Placeholder() for _ in document), sql.Identifier(FIELDS[table][0]))
        with self.conn.transaction(), self.conn.cursor() as cur:
            cur.execute(statement, list(document.values()))
            return cur.fetchone()[0]

    def update(self, table, key, changes):
        from psycopg import sql
        self._fields(table, key)
        self._fields(table, changes)
        if not key or not changes or FIELDS[table][0] in changes:
            raise ValueError("key and mutable changes are required")
        statement = sql.SQL("UPDATE {}.{} SET {} WHERE ctid = (SELECT ctid FROM {}.{} WHERE {} LIMIT 1)").format(
            sql.Identifier("workforce_operational"), sql.Identifier(table),
            sql.SQL(", ").join(sql.SQL("{} = %s").format(sql.Identifier(k)) for k in changes),
            sql.Identifier("workforce_operational"), sql.Identifier(table), self._where(key))
        with self.conn.transaction(), self.conn.cursor() as cur:
            cur.execute(statement, [*changes.values(), *key.values()])
            return cur.rowcount


def _normalize(value):
    from decimal import Decimal
    return Decimal(str(value)) if isinstance(value, (float, Decimal)) else value


def load_operational(conn, tables):
    """Insert only, compare existing primary keys, fail on any other unique conflict."""
    from psycopg import sql
    with conn.transaction():
        with conn.cursor() as cur:
            for table, fields in FIELDS.items():
                insert = sql.SQL("INSERT INTO {}.{} ({}) VALUES ({}) ON CONFLICT DO NOTHING").format(
                    sql.Identifier("workforce_operational"), sql.Identifier(table),
                    sql.SQL(", ").join(map(sql.Identifier, fields)), sql.SQL(", ").join(sql.Placeholder() for _ in fields))
                select = sql.SQL("SELECT {} FROM {}.{} WHERE {} = %s").format(
                    sql.SQL(", ").join(map(sql.Identifier, fields)), sql.Identifier("workforce_operational"),
                    sql.Identifier(table), sql.Identifier(fields[0]))
                for row in tables[table][list(fields)].itertuples(index=False, name=None):
                    values = tuple(_value(v) for v in row)
                    cur.execute(insert, values)
                    if cur.rowcount == 0:
                        cur.execute(select, (values[0],))
                        existing = cur.fetchone()
                        if existing is None or tuple(map(_normalize, existing)) != tuple(map(_normalize, values)):
                            raise ValueError(f"conflicting existing {table} row: {values[0]}")


def load_all(conn, tables):
    with conn.transaction():
        load_operational(conn, tables)
        load(conn, tables)


def reconcile_operational(conn):
    """Check exact mirrored fields, including keys, in both directions."""
    checks = {}
    for table, operational, reporting in [
        ("employees", "id, dept", "id, dept"),
        ("attendance", "record_id, person, date::date, state, working_hours", "record_id, person, work_date, state, working_hours"),
        ("payroll", "id, person, (month || '-01')::date, basic, housing, allowance, gross, pension, tax, net", "id, person, month, basic, housing, allowance, gross, pension, tax, net"),
    ]:
        query = f"SELECT NOT EXISTS ((SELECT {operational} FROM workforce_operational.{table} EXCEPT SELECT {reporting} FROM workforce_reporting.{table}) UNION ALL (SELECT {reporting} FROM workforce_reporting.{table} EXCEPT SELECT {operational} FROM workforce_operational.{table}))"
        checks[table + "_operational_match"] = conn.execute(query).fetchone()[0]
    return checks
