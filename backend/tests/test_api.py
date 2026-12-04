import os
import tempfile
import unittest
from pathlib import Path

os.environ["DISPATCHER_PASSWORD"] = "test-dispatcher-password"
os.environ["DISPATCHER_TOKEN_SECRET"] = "unit-test-secret-that-is-at-least-32-bytes-long"
os.environ.pop("OPENAI_API_KEY", None)
test_directory = tempfile.TemporaryDirectory()
os.environ["DATABASE_PATH"] = str(Path(test_directory.name) / "test.sqlite3")

from fastapi.testclient import TestClient

from backend.app import main


class AqylUyApiTests(unittest.TestCase):
    def setUp(self):
        main.DATABASE_PATH = Path(test_directory.name) / f"{self._testMethodName}.sqlite3"
        main.initialize_database()
        self.client = TestClient(main.app)

    def submit(self, building_id: str, description: str) -> dict:
        response = self.client.post(
            "/api/tickets",
            json={"building_id": building_id, "entrance": 2, "description": description},
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def dispatcher_token(self) -> str:
        response = self.client.post(
            "/api/dispatcher/login",
            json={"password": "test-dispatcher-password"},
        )
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["access_token"]

    def test_bilingual_duplicate_merge_shares_status_and_rejects_false_matches(self):
        first = self.submit("12", "Екінші подъезде төбеден су тамып тұр")
        second = self.submit("12", "На лестнице второго подъезда с потолка капает вода")
        other_building = self.submit("18", "На лестнице второго подъезда с потолка капает вода")
        different_issue = self.submit("12", "Во втором подъезде не горит свет")

        self.assertEqual(first["analysis_source"], "rules")
        self.assertEqual(first["category"], "Протечка")
        self.assertNotEqual(first["status_token"], first["id"])

        token = self.dispatcher_token()
        headers = {"Authorization": f"Bearer {token}"}
        suggestions = self.client.get("/api/dispatcher/similar", headers=headers)
        self.assertEqual(suggestions.status_code, 200, suggestions.text)
        pairs = {
            frozenset((item["first"]["id"], item["second"]["id"]))
            for item in suggestions.json()
        }
        self.assertIn(frozenset((first["id"], second["id"])), pairs)
        self.assertNotIn(frozenset((first["id"], other_building["id"])), pairs)
        self.assertNotIn(frozenset((first["id"], different_issue["id"])), pairs)

        merged = self.client.post(
            "/api/dispatcher/merge",
            headers=headers,
            json={"first_ticket_id": first["id"], "second_ticket_id": second["id"]},
        )
        self.assertEqual(merged.status_code, 200, merged.text)
        self.assertCountEqual(merged.json()["ticket_ids"], [first["id"], second["id"]])

        update = self.client.patch(
            f"/api/dispatcher/tickets/{first['id']}",
            headers=headers,
            json={"status": "В работе"},
        )
        self.assertEqual(update.status_code, 200, update.text)
        for ticket in (first, second):
            status_response = self.client.get(f"/api/status/{ticket['status_token']}")
            self.assertEqual(status_response.status_code, 200, status_response.text)
            self.assertEqual(status_response.json()["status"], "В работе")
        self.assertEqual(
            self.client.get(f"/api/status/{other_building['status_token']}").json()["status"],
            "Принято",
        )

    def test_dispatcher_mutations_require_login(self):
        response = self.client.patch(
            "/api/dispatcher/tickets/not-a-ticket",
            json={"status": "Решено"},
        )
        self.assertEqual(response.status_code, 401)

    def test_status_token_is_required_and_invalid_token_is_not_found(self):
        created = self.submit("12", "Подъездная дверь не закрывается")
        self.assertEqual(
            self.client.get(f"/api/status/{created['status_token']}").status_code,
            200,
        )
        self.assertEqual(self.client.get("/api/status/not-a-real-token").status_code, 404)


if __name__ == "__main__":
    unittest.main()
