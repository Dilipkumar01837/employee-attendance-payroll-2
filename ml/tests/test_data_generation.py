from src.data_generation import generate
import pandas as pd


def test_seed():
    a, b = generate(), generate()
    for key, df in a.items():
        pd.testing.assert_frame_equal(df, b[key])
    assert len(a["employees"]) == 180 and len(a["payroll"]) == 2160
    assert len(a["attendance"].drop_duplicates(["person", "date"])) == 46980
    assert a["attendance_labels"].defect.nunique() == 7
    assert not generate(43)["payroll"].equals(a["payroll"])
