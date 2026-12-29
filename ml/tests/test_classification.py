import joblib, numpy as np, pandas as pd
from src.config import OUT, MODELS
from src.classification import train
from src.feature_engineering import ATT


def test_fit():
    x = pd.read_csv(OUT / "attendance_features.csv")
    p, m = train(x)
    assert set(m["test"]) == {"Tree", "Forest"}
    assert all(sum(map(sum, r["matrix"])) == m["sizes"][-1] for r in m["test"].values())
    np.testing.assert_array_equal(
        p.predict(x[ATT]),
        joblib.load(MODELS / "attendance_pipeline.joblib").predict(x[ATT]),
    )
