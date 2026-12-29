
import pytest
from decimal import Decimal
from payroll.calculator import calculate_payroll


def test_normal_payroll():
    result = calculate_payroll(25000, 5000, 2000)

    assert result["gross_salary"] == Decimal("30000.00")
    assert result["net_salary"] == Decimal("28000.00")


def test_zero_allowances():
    result = calculate_payroll(20000, 0, 1000)

    assert result["gross_salary"] == Decimal("20000.00")
    assert result["net_salary"] == Decimal("19000.00")


def test_zero_deductions():
    result = calculate_payroll(30000, 5000, 0)

    assert result["net_salary"] == Decimal("35000.00")


def test_negative_salary():
    with pytest.raises(ValueError):
        calculate_payroll(-10000, 2000, 1000)


def test_deduction_exceeds_gross():
    with pytest.raises(ValueError):
        calculate_payroll(20000, 3000, 25000)


def test_decimal_rounding():
    result = calculate_payroll(10000.555, 0, 0)

    assert result["basic_salary"] == Decimal("10000.56")
