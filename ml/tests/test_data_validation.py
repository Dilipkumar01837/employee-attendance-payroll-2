import pytest
from src.data_validation import validate, read


@pytest.mark.parametrize("index", range(4))
def test_empty(index):
    data = read()
    data[index] = data[index].iloc[0:0]
    with pytest.raises(ValueError):
        validate(*data)


def test_payroll_identity():
    data = read()
    data[-1].loc[0, "net"] += 1
    with pytest.raises(ValueError):
        validate(*data)
