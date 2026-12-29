import unittest

from analytics.aggregate_service import calculate_analytics


class TestAnalytics(unittest.TestCase):

    def test_attendance_percentage(self):
        data = {
            "total_employees": 100,
            "present_employees": 85,
            "absent_employees": 10,
            "on_leave": 5
        }

        result = calculate_analytics(data)

        self.assertEqual(result["total_employees"], 100)
        self.assertEqual(result["present_employees"], 85)
        self.assertEqual(result["absent_employees"], 10)
        self.assertEqual(result["on_leave"], 5)
        self.assertEqual(result["attendance_percentage"], 85.0)

    def test_department_distribution(self):
        data = {
            "total_employees": 100,
            "present_employees": 85,
            "absent_employees": 10,
            "on_leave": 5,
            "department_distribution": {
                "IT": 40,
                "HR": 20,
                "Finance": 40
            }
        }

        result = calculate_analytics(data)

        self.assertEqual(
            result["department_distribution"],
            {"IT": 40, "HR": 20, "Finance": 40}
        )

    def test_leave_distribution(self):
        data = {
            "total_employees": 100,
            "present_employees": 85,
            "absent_employees": 10,
            "on_leave": 5,
            "leave_distribution": {
                "Casual": 3,
                "Sick": 2
            }
        }

        result = calculate_analytics(data)

        self.assertEqual(
            result["leave_distribution"],
            {"Casual": 3, "Sick": 2}
        )


if __name__ == "__main__":
    unittest.main()