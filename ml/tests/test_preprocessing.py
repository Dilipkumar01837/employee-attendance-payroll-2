from src.feature_engineering import ATT, attendance_features
from src.data_preprocessing import split
from src.config import OUT, MODELS, RAW
import pandas as pd
import joblib, numpy as np


def test_imputation():
    x = pd.read_csv(OUT / "attendance_features.csv")
    p = joblib.load(MODELS / "attendance_pipeline.joblib")
    assert x[ATT].isna().any().any()
    assert np.isfinite(p[0].transform(x[ATT])).all()
    assert not {"review", "defect", "person", "record_id"} & set(ATT)


def test_duplicate_partition():
    a = pd.read_csv(RAW / "attendance.csv").set_index("record_id")
    x = pd.read_csv(OUT / "attendance_features.csv")
    groups = [
        set(zip(a.loc[d.record_id].person, a.loc[d.record_id].date)) for d in split(x)
    ]
    assert sum(map(len, groups)) == len(set.union(*groups))
