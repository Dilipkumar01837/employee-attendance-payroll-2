"""Small academic data store. SQLite for local tests; Mongo replica set for shared demo."""
import json
import sqlite3
from contextlib import contextmanager, closing
from pathlib import Path

COLLECTIONS = {"people": "employees", "shifts": "attendance", "requests": "leaves",
               "slips": "payroll", "users": "users", "audit": "audit", "sessions": "sessions", "departments":"departments", "reports":"reports"}

class SQLiteStore:
    def __init__(self, path):
        self.path = path
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(path)) as db:
            db.execute("CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)")
            db.commit()
    @contextmanager
    def transaction(self, write=False):
        db = sqlite3.connect(self.path, timeout=15)
        try:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            row = db.execute("SELECT body FROM state WHERE id=1").fetchone()
            state = json.loads(row[0]) if row else {k: [] for k in COLLECTIONS}
            for k in COLLECTIONS: state.setdefault(k, [])
            yield state
            if write:
                db.execute("INSERT INTO state VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
                           (json.dumps(state, allow_nan=False),))
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

class MongoStore:
    """Uses Varshini's collection schema/indexes. Requires transactions (Atlas/replica set).
    Bounded academic dataset only; production should use scoped queries and migrations.
    """
    def __init__(self, uri, name):
        from data_engineering.mongo import connect, setup
        self.client, self.db = connect(uri, name)
        setup(self.db)
        self.db.sessions.create_index("id", unique=True)
        self.db.integration_lock.update_one({"_id": "workspace"}, {"$setOnInsert": {"revision": 0}}, upsert=True)
    @contextmanager
    def transaction(self, write=False):
        from pymongo.read_concern import ReadConcern
        from pymongo.write_concern import WriteConcern
        with self.client.start_session() as session:
            with session.start_transaction(read_concern=ReadConcern("snapshot"), write_concern=WriteConcern("majority")):
                if write:
                    # Serialize state transitions; conflicting transactions fail rather than silently overwrite.
                    self.db.integration_lock.update_one({"_id": "workspace"}, {"$inc": {"revision": 1}}, session=session)
                state = {k: list(self.db[c].find({}, {"_id": 0}, session=session)) for k,c in COLLECTIONS.items()}
                before = json.loads(json.dumps(state)) if write else None
                yield state
                if write:
                    for k,c in COLLECTIONS.items():
                        key = "record_id" if k == "shifts" else "id"
                        old = {r[key]: r for r in before[k]}
                        new = {r[key]: r for r in state[k]}
                        for id in old.keys() - new.keys():
                            self.db[c].delete_one({key: id}, session=session)
                        for id,row in new.items():
                            if old.get(id) != row:
                                self.db[c].replace_one({key: id}, row, upsert=True, session=session)
