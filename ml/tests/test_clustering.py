import pandas as pd, joblib, numpy as np
from threadpoolctl import threadpool_limits
from src.clustering import train
from src.feature_engineering import CL
from src.config import OUT, MODELS


def test_groups():
    c = pd.read_csv(OUT / "department_features.csv").set_index("dept")
    with threadpool_limits(limits=1):
        p, k = train(c)
        y = joblib.load(MODELS / "clustering_pipeline.joblib").predict(c[CL])
    assert len(y) == 6 and len(set(y)) == k["k"] and 2 <= k["k"] <= 5
    np.testing.assert_array_equal(y, p[-1].labels_)
