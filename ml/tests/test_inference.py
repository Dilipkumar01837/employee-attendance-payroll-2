import pytest, json
from services import forecast_payroll, validate_attendance_record
from src.demo import examples
from src.inference import ModelError


def test_pay():
    out = forecast_payroll(examples()[0])
    assert set(out) == set(
        "department forecast_period predicted_payroll currency model_version disclaimer".split()
    )
    assert (
        out["forecast_period"] == "2026-01"
        and out["currency"] == "INR"
        and isinstance(out["predicted_payroll"], float)
    )
    json.dumps(out, allow_nan=False)


@pytest.mark.parametrize(
    "state,start,end,hours,review",
    [
        ("closed", "09:00", "17:00", 8, False),
        ("closed", "09:00", None, 8, True),
        ("leave", None, None, None, False),
        ("absent", None, None, None, False),
        ("ongoing", "09:00", None, None, False),
    ],
)
def test_record(state, start, end, hours, review):
    a = examples()[1]
    out = validate_attendance_record(
        dict(a, state=state, start=start, end=end, working_hours=hours)
    )
    assert set(out) == set(
        "record_id predicted_class valid review_score model_version human_review_recommended disclaimer".split()
    )
    assert out["predicted_class"] == ("requires_review" if review else "valid")
    assert out["valid"] != review and out["human_review_recommended"] == review
    assert 0 <= out["review_score"] <= 1
    json.dumps(out, allow_nan=False)


@pytest.mark.parametrize(
    "bad",
    [
        dict(date="2025-02-30"),
        dict(start="25:00"),
        dict(working_hours=float("nan")),
        dict(duplicate="false"),
        dict(state="unknown"),
        dict(record_id=""),
    ],
)
def test_bad(bad):
    with pytest.raises(ValueError):
        validate_attendance_record({**examples()[1], **bad})


@pytest.mark.parametrize(
    "bad",
    [
        dict(net=-1),
        dict(month="2021-09"),
        dict(employee_count=True),
        dict(attendance_rate=2),
    ],
)
def test_history(bad):
    p = examples()[0]
    p["history"][1].update(bad)
    with pytest.raises(ValueError):
        forecast_payroll(p)


def test_unavailable(monkeypatch):
    monkeypatch.setenv("WORKFORCE_MODEL_DIR", "missing-model-directory-for-test")
    for fn, p in zip([forecast_payroll, validate_attendance_record], examples()):
        with pytest.raises(ValueError):
            fn({})
        with pytest.raises(ModelError):
            fn(p)
