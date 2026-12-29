import unittest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


class TestAPIValidation(unittest.TestCase):

    def test_empty_chat_question(self):
        response = client.post(
            "/api/ai/chat",
            json={"question": "   ", "context": ""}
        )
        self.assertEqual(response.status_code, 422)

    def test_empty_content_instructions(self):
        response = client.post(
            "/api/ai/draft",
            json={
                "content_type": "Announcement",
                "instructions": " "
            }
        )
        self.assertEqual(response.status_code, 422)

    def test_empty_report_data(self):
        response = client.post(
            "/api/ai/report",
            json={"data": {}}
        )
        self.assertEqual(response.status_code, 422)


if __name__ == "__main__":
    unittest.main()