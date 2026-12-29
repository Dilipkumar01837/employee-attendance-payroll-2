
import json
from pathlib import Path
from datetime import datetime
from payroll.calculator import calculate_payroll


def generate_payslip(
    employee_id,
    employee_name,
    month,
    basic_salary,
    allowances,
    deductions
):
    salary = calculate_payroll(
        basic_salary,
        allowances,
        deductions
    )

    payslip = {
        "employee_id": employee_id,
        "employee_name": employee_name,
        "payroll_month": month,
        "basic_salary": str(salary["basic_salary"]),
        "allowances": str(salary["allowances"]),
        "gross_salary": str(salary["gross_salary"]),
        "deductions": str(salary["deductions"]),
        "net_salary": str(salary["net_salary"]),
        "generated_at": datetime.now().isoformat(timespec="seconds")
    }

    return payslip


def save_payslip(payslip):
    output_folder = Path("payslips")
    output_folder.mkdir(exist_ok=True)

    employee_id = payslip["employee_id"]
    month = payslip["payroll_month"]

    filename = f"{employee_id}_{month}_payslip.json"
    file_path = output_folder / filename

    try:
        with open(file_path, "x", encoding="utf-8") as file:
            json.dump(payslip, file, indent=4)

    except FileExistsError:
        raise ValueError(
            f"Payroll already exists for {employee_id} for {month}"
        )

    return file_path


# Main function
if __name__ == "__main__":

    payslip = generate_payslip(
        employee_id="EMP002",
        employee_name="Rahul",
        month="January-2027",
        basic_salary=30000,
        allowances=5000,
        deductions=2000
    )

    file_path = save_payslip(payslip)

    print("\nPayslip generated successfully!")
    print("File saved at:", file_path)
    print("\nPayslip Details:")
    print(json.dumps(payslip, indent=4))
