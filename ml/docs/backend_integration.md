# Handoff to Sanjhana

Proposed routes only. Import from the repository root with the ML dependencies installed. The application owns authentication, scope checks, aggregation and HTTP error mapping.

```python
from ml.services import forecast_payroll, validate_attendance_record
from ml.src.inference import ModelError

def handle(function, body):
    try:
        return function(body), 200
    except ValueError as exc:
        return {"error": str(exc)}, 422
    except ModelError:
        return {"error": "ML service unavailable"}, 503
```

This helper returns a body and status pair for the caller to convert to a FastAPI JSONResponse. Both functions require exact keys. Use a trusted local artifact directory containing metadata and the corresponding Joblib pipeline. WORKFORCE_MODEL_DIR optionally overrides the default ml/models. Set it in the process environment to an absolute directory. No .env loader is required. Never load user-supplied Joblib files.

## POST /api/ml/forecast
Call forecast_payroll with dept (one of the six documented strings) and history (exactly three consecutive completed months, oldest first). Each entry requires month (YYYY-MM, years 1900–2200), net (department INR from 1 to 10¹²), employee_count (integer 1–10 million), attendance_rate (fraction from 0 to 1). Confirm aggregate net and INR versus paise with payroll before use.

```json
{"dept":"Design","history":[{"month":"2025-08","net":1200000,"employee_count":24,"attendance_rate":0.94},{"month":"2025-09","net":1250000,"employee_count":24,"attendance_rate":0.95},{"month":"2025-10","net":1230000,"employee_count":24,"attendance_rate":0.93}]}
```

Returns department, forecast_period (next YYYY-MM), currency (INR), model_version and disclaimer as strings, plus predicted_payroll as a decimal number.

## POST /api/ml/validate-record
Call validate_attendance_record with a nonblank record_id string up to 128 trimmed characters, date (YYYY-MM-DD), state (closed, absent, leave or ongoing), start and end (nullable HH:MM in Asia/Kolkata), working_hours (nullable number 0–24) and duplicate (boolean computed by the server from the person-day group). A missing clock must be explicit null. For leave and absence all three time fields must be null. Ongoing requires only start populated. Closed records may have missing or reversed times.

```json
{"record_id":"DEMO-1","date":"2025-12-19","state":"closed","start":"09:00","end":null,"working_hours":8,"duplicate":false}
```

Returns record_id, predicted_class (valid or requires_review), model_version and disclaimer as strings, valid and human_review_recommended as booleans, and review_score as an uncalibrated number from 0 to 1. Human reviewers decide corrections. No automated payroll or disciplinary use. See reports/predictions.json for both executed request/response pairs. No clustering endpoint is needed.
