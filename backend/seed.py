"""Explicit fictional accounts, using the team's ETL pipeline and opaque IDs."""
from datetime import date
from data_engineering import synthetic, etl, pipeline
from .security import hash_password

def seed(state, password, year=None):
    if state["people"] or state["users"]:
        raise ValueError("Refusing to seed a nonempty workspace")
    if len(password) < 12:
        raise ValueError("Use a fictional demo password of at least 12 characters")
    year = year or date.today().year - 1
    raw = synthetic.generate(seed=42, employees=12, year=year)
    clean, _, _, _, counts = etl.process(raw)
    if not all(pipeline.reconcile(clean, counts).values()):
        raise ValueError("ETL reconciliation failed")
    def records(name):
        import json
        return json.loads(clean[name].to_json(orient="records"))
    for k,source in [("people","employees"),("shifts","attendance"),("requests","leaves"),("slips","payroll")]:
        state[k] = records(source)
    for i,p in enumerate(state["people"]):
        p["role"] = ["Employee","HR","Admin"][i] if i < 3 else "Employee"
        p["email"] = ["employee@example.test","hr@example.test","admin@example.test"][i] if i < 3 else p["email"]
        if i < 3:
            state["users"].append({"id":"U-"+p["id"],"employee_id":p["id"],"email":p["email"],
                                   "role":p["role"],"active":True,"password_hash":hash_password(password)})
    people = {p["id"]:p for p in state["people"]}
    for s in state["slips"]:
        p = people[s["person"]]
        s["issuedTo"] = {k:p[k] for k in ("name","dept","title")}
        # Explicit fictional approved examples for viewing and analytics.
        s["status"] = "Approved" if s["month"] < f"{year}-12" else "Draft"
