"""Opt-in MongoDB setup and small repository API for backend integration."""
from __future__ import annotations

REQUIRED = {
    "users": {"id": "string", "employee_id": "string", "email": "string", "role": "string", "active": "bool"},
    "employees": {"id": "string", "name": "string", "email": "string", "dept": "string", "title": "string", "role": "string", "joined": "string", "active": "bool"},
    "attendance": {"record_id": "string", "person": "string", "date": "string", "state": "string"},
    "leaves": {"id": "string", "person": "string", "from": "string", "to": "string", "kind": "string", "reason": "string", "status": "string"},
    "payroll": {"id": "string", "person": "string", "month": "string", "basic": "number", "housing": "number", "allowance": "number", "gross": "number", "pension": "number", "tax": "number", "net": "number", "status": "string"},
    "audit": {"id": "string", "actor_id": "string", "action": "string", "entity_type": "string", "entity_id": "string", "timestamp": "string"},
}
INDEXES = {
    "users": [([("id", 1)], True), ([("email", 1)], True), ([("employee_id", 1)], True)],
    "employees": [([("id", 1)], True), ([("email", 1)], True), ([("dept", 1)], False)],
    "attendance": [([("record_id", 1)], True), ([("person", 1), ("date", 1)], True), ([("date", 1)], False)],
    "leaves": [([("id", 1)], True), ([("person", 1), ("from", 1)], False)],
    "payroll": [([("id", 1)], True), ([("person", 1), ("month", 1)], True), ([("month", 1)], False)],
    "audit": [([("id", 1)], True), ([("entity_type", 1), ("entity_id", 1), ("timestamp", 1)], False)],
}


def validator(collection):
    properties = {field: {"bsonType": typ} for field, typ in REQUIRED[collection].items()}
    if collection == "attendance":
        properties.update({"state": {"enum": ["closed", "ongoing", "leave", "absent"]},
                           "date": {"bsonType": "string", "pattern": r"^\d{4}-\d{2}-\d{2}$"},
                           "start": {"bsonType": ["string", "null"]}, "end": {"bsonType": ["string", "null"]},
                           "working_hours": {"bsonType": ["number", "null"]}})
    if collection == "payroll":
        properties["month"] = {"bsonType": "string", "pattern": r"^\d{4}-(0[1-9]|1[0-2])$"}
    return {"$jsonSchema": {"bsonType": "object", "required": list(REQUIRED[collection]), "properties": properties}}


def string_fields(collection):
    """String fields from the collection schema, including optional strings."""
    fields = {field for field, typ in REQUIRED[collection].items() if typ == "string"}
    for field, spec in validator(collection)["$jsonSchema"]["properties"].items():
        typ = spec.get("bsonType")
        if typ == "string" or isinstance(typ, list) and "string" in typ:
            fields.add(field)
    return fields


def connect(uri: str, database: str):
    if not uri or not database:
        raise ValueError("MONGODB_URI and MONGODB_DATABASE are required")
    if not database.endswith("_dev"):
        raise ValueError("MongoDB database name must end in _dev")
    from pymongo import MongoClient
    client = MongoClient(uri, serverSelectionTimeoutMS=5000)
    return client, client[database]


def setup(db):
    """Create missing collections and indexes; refuse to change existing validators."""
    existing = set(db.list_collection_names())
    for name in REQUIRED:
        if name in existing:
            options = db.command("listCollections", filter={"name": name})["cursor"]["firstBatch"][0].get("options", {})
            if options.get("validator") != validator(name):
                raise ValueError(f"{name}: existing collection validator differs; migrate explicitly")
        else:
            db.create_collection(name, validator=validator(name), validationLevel="strict")
        for keys, unique in INDEXES[name]:
            db[name].create_index(keys, unique=unique)


class Repository:
    """Synchronous PyMongo operations; backend owns authorization and lifecycle."""
    def __init__(self, db):
        self.db = db

    def get(self, collection, key):
        self._check(collection)
        return self.db[collection].find_one(key, {"_id": 0})

    def list(self, collection, query=None, *, limit=100, skip=0):
        self._check(collection)
        if not 1 <= limit <= 1000 or skip < 0:
            raise ValueError("invalid pagination")
        return list(self.db[collection].find(query or {}, {"_id": 0}).skip(skip).limit(limit))

    def insert(self, collection, document):
        self._check(collection)
        return self.db[collection].insert_one(dict(document)).inserted_id

    def update(self, collection, key, changes):
        self._check(collection)
        if not changes or any(k.startswith("$") or "." in k or k == "_id" for k in changes):
            raise ValueError("invalid update fields")
        return self.db[collection].update_one(key, {"$set": dict(changes)}).modified_count

    @staticmethod
    def _check(collection):
        if collection not in REQUIRED:
            raise ValueError("unknown collection")


def insert_missing(db, tables, batch_size=1000):
    """Insert missing records in bounded batches; never overwrite existing rows."""
    from pymongo.errors import BulkWriteError, DuplicateKeyError
    if not isinstance(batch_size, int) or isinstance(batch_size, bool) or batch_size < 1:
        raise ValueError("batch_size must be a positive integer")
    for name in REQUIRED:
        key = "record_id" if name == "attendance" else "id"
        text_fields = string_fields(name)
        table = tables[name]
        processed = inserted = skipped = 0
        if table.empty:
            print(f"{name}: processed=0/0 inserted=0 skipped=0", flush=True)
        for offset in range(0, len(table), batch_size):
            rows = table.iloc[offset:offset + batch_size].to_dict("records")
            rows = [{k: (None if _is_null(v) else str(v) if k in text_fields
                          else v.item() if hasattr(v, "item") else v)
                     for k, v in row.items()} for row in rows]
            existing = {row[key]: row for row in db[name].find(
                {key: {"$in": list({row[key] for row in rows})}}, {"_id": 0})}
            pending = {}
            batch_skipped = 0
            for row in rows:
                identifier = row[key]
                previous = existing.get(identifier, pending.get(identifier))
                if previous is not None:
                    if previous != row:
                        raise ValueError(f"conflicting existing or input {name} document: {identifier}")
                    batch_skipped += 1
                else:
                    pending[identifier] = row
            if pending:
                try:
                    db[name].insert_many(list(pending.values()), ordered=True)
                except DuplicateKeyError as exc:
                    raise ValueError(f"conflicting unique key while inserting {name}; rerun after checking existing data") from exc
                except BulkWriteError as exc:
                    if any(error.get("code") == 11000 for error in exc.details.get("writeErrors", [])):
                        raise ValueError(f"conflicting unique key while inserting {name}; rerun after checking existing data") from exc
                    raise
            processed += len(rows)
            inserted += len(pending)
            skipped += batch_skipped
            print(f"{name}: processed={processed}/{len(table)} inserted={inserted} skipped={skipped}", flush=True)


def _is_null(value):
    import pandas as pd
    return bool(pd.isna(value))
