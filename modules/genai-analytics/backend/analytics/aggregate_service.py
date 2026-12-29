def calculate_analytics(data: dict):
    """
    Process verified aggregate HR analytics data.
    """

    total_employees = data.get("total_employees")
    present_employees = data.get("present_employees")
    absent_employees = data.get("absent_employees")
    on_leave = data.get("on_leave")

    attendance_percentage = data.get("attendance_percentage")

    if attendance_percentage is None:
        if total_employees and total_employees > 0:
            attendance_percentage = round(
                (present_employees or 0) / total_employees * 100, 2
            )

    return {
        "total_employees": total_employees,
        "present_employees": present_employees,
        "absent_employees": absent_employees,
        "on_leave": on_leave,
        "attendance_percentage": attendance_percentage,
        "department_distribution": data.get(
            "department_distribution", {}
        ),
        "leave_distribution": data.get(
            "leave_distribution", {}
        )
    }