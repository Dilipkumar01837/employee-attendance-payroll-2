
import pytest
import json
from payslips.generator import generate_payslip, save_payslip


def test_payslip_generation():
    payslip = generate_payslip(
        "EMP101",
        "Test Employee",
        "January-2027",
        25000,
        5000,
        2000
    )

    assert payslip["employee_id"] == "EMP101"
    assert payslip["gross_salary"] == "30000.00"
    assert payslip["net_salary"] == "28000.00"


def test_payslip_file_creation(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    payslip = generate_payslip(
        "EMP102",
        "Sample Employee",
        "February-2027",
        20000,
        3000,
        1000
    )

    file_path = save_payslip(payslip)

    assert file_path.exists()

    with open(file_path, "r", encoding="utf-8") as file:
        saved_data = json.load(file)

    assert saved_data["employee_id"] == "EMP102"
    assert saved_data["net_salary"] == "22000.00"


def test_duplicate_payslip_prevention(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    payslip = generate_payslip(
        "EMP103",
        "Duplicate Test",
        "March-2027",
        25000,
        5000,
        2000
    )

    save_payslip(payslip)

    with pytest.raises(ValueError, match="Payroll already exists"):
        save_payslip(payslip)
