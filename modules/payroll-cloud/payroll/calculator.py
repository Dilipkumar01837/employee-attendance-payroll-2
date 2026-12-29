
from decimal import Decimal, ROUND_HALF_UP


def money(value):
    """Convert values into two-decimal monetary amounts."""
    amount = Decimal(str(value))

    if not amount.is_finite():
        raise ValueError("Amount must be a finite number")

    return amount.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )


def calculate_payroll(
    basic_salary,
    allowances=0,
    deductions=0
):
    """Calculate employee gross and net salary."""

    basic = money(basic_salary)
    allowance = money(allowances)
    deduction = money(deductions)

    if basic < 0 or allowance < 0 or deduction < 0:
        raise ValueError("Salary and amounts cannot be negative")

    gross_salary = money(basic + allowance)

    if deduction > gross_salary:
        raise ValueError("Deductions cannot exceed gross salary")

    net_salary = money(gross_salary - deduction)

    return {
        "basic_salary": basic,
        "allowances": allowance,
        "gross_salary": gross_salary,
        "deductions": deduction,
        "net_salary": net_salary
    }


if __name__ == "__main__":

    result = calculate_payroll(
        basic_salary=25000,
        allowances=5000,
        deductions=2000
    )

    print("EMPLOYEE PAYROLL DETAILS")
    print("------------------------")

    for key, value in result.items():
        print(f"{key}: Rs. {value}")
