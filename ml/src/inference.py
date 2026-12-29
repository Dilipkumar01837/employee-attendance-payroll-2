"""Only load artifacts produced by the trusted training environment."""

import os, json, math, re
from datetime import date
from pathlib import Path
import joblib
import pandas as pd
from .config import MODELS, DEPTS, STATES
from .feature_engineering import PAY, history_features, attendance_features
from .data_validation import require


class ModelError(RuntimeError):
    """A trained pipeline is unavailable or incompatible."""


def predict(name, x):
    root = Path(os.environ.get("WORKFORCE_MODEL_DIR", MODELS))
    try:
        meta = json.loads((root / "model_metadata.json").read_text())
        model = joblib.load(root / f"{name}_pipeline.joblib")
        require(list(x) == meta["features"][name], "Feature mismatch")
        y = float(model.predict(x)[0])
        score = float(model.predict_proba(x)[0, 1]) if name == "attendance" else None
        require(
            math.isfinite(y)
            and y >= 0
            and (score is None or (y in (0, 1) and 0 <= score <= 1)),
            "Invalid prediction",
        )
        return y, score, meta["version"]
    except Exception as exc:
        raise ModelError(f"{name} model unavailable or incompatible") from exc


def fields(d, keys):
    require(
        isinstance(d, dict) and set(d) == set(keys.split()), "Expected fields " + keys
    )


def number(x, low, high):
    require(
        type(x) in (int, float) and low <= x <= high and math.isfinite(x),
        "Invalid numeric input",
    )


def forecast_payroll(payload: dict) -> dict:
    fields(payload, "dept history")
    d, h = payload["dept"], payload["history"]
    require(
        d in DEPTS and isinstance(h, list) and len(h) == 3,
        "Expected known department and three months",
    )
    for row in h:
        fields(row, "month net employee_count attendance_rate")
        require(
            isinstance(row["month"], str)
            and re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", row["month"])
            and 1900 <= int(row["month"][:4]) <= 2200,
            "Invalid month",
        )
        number(row["net"], 1, 1e12)
        number(row["attendance_rate"], 0, 1)
        require(
            type(row["employee_count"]) is int
            and row["employee_count"] > 0
            and row["employee_count"] <= 10000000,
            "Invalid count",
        )
    require(
        [r["month"] for r in h]
        == pd.period_range(h[0]["month"], periods=3, freq="M").astype(str).tolist(),
        "History must be consecutive, oldest first",
    )
    z = history_features(pd.DataFrame(h).assign(dept=d)).tail(1)
    y, _, v = predict("payroll", z[PAY])
    return dict(
        department=d,
        forecast_period=z.period.iloc[0],
        predicted_payroll=round(y, 2),
        currency="INR",
        model_version=v,
        disclaimer="Synthetic advisory estimate only. Never use to set individual pay.",
    )


def validate_attendance_record(payload: dict) -> dict:
    fields(payload, "record_id date state start end working_hours duplicate")
    rid = payload["record_id"]
    require(isinstance(rid, str) and 0 < len(rid.strip()) <= 128, "Invalid record ID")
    require(
        isinstance(payload["date"], str)
        and re.fullmatch(r"\d{4}-\d{2}-\d{2}", payload["date"]),
        "Expected YYYY-MM-DD",
    )
    date.fromisoformat(payload["date"])
    require(
        payload["state"] in STATES and type(payload["duplicate"]) is bool,
        "Invalid state or duplicate flag",
    )
    for key in ("start", "end"):
        value = payload[key]
        require(
            value is None
            or (
                isinstance(value, str)
                and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value)
            ),
            "Expected local HH:MM or null",
        )
    if payload["working_hours"] is not None:
        number(payload["working_hours"], 0, 24)
    if payload["state"] in ("leave", "absent"):
        require(
            all(payload[k] is None for k in ["start", "end", "working_hours"]),
            "Unexpected times for non-working day",
        )
    if payload["state"] == "ongoing":
        require(
            payload["start"] is not None
            and payload["end"] is None
            and payload["working_hours"] is None,
            "Invalid ongoing shift",
        )
    x = pd.DataFrame([payload]).astype({"working_hours": float, "duplicate": int})
    y, s, v = predict("attendance", attendance_features(x))
    return dict(
        record_id=rid,
        predicted_class="requires_review" if y else "valid",
        valid=not bool(y),
        review_score=s,
        model_version=v,
        human_review_recommended=bool(y),
        disclaimer="Uncalibrated synthetic model. No automated pay, eligibility or disciplinary action.",
    )
