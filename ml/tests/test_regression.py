import joblib, pandas as pd, numpy as np
from src.regression import train
from src.feature_engineering import PAY, history_features
from src.config import OUT, MODELS


def test_regression():
    z = pd.read_csv(OUT / "payroll_features.csv")
    model, m, t, p = train(z)
    assert m["sizes"] == [30, 12, 12] and len(p) == 3
    np.testing.assert_allclose(
        joblib.load(MODELS / "payroll_pipeline.joblib").predict(t[PAY]),
        model.predict(t[PAY]),
    )


def test_future():
    h = pd.read_csv(OUT / "department_month.csv")
    old = history_features(h)
    h.loc[h.month >= "2025-11", ["net", "employee_count", "attendance_rate"]] = 0
    new = history_features(h)
    mask = old.period <= "2025-11"
    pd.testing.assert_frame_equal(old.loc[mask, PAY], new.loc[mask, PAY])
