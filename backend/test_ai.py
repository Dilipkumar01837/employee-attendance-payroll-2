"""Provider wiring and gated HR routes, using an in-process HTTP mock."""
import json
import os
import tempfile
import unittest
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
from backend.main import create_app
from backend.store import SQLiteStore
from llm_client import LLMClient, provider_settings


class ProviderTest(unittest.IsolatedAsyncioTestCase):
    async def test_groq_contract(self):
        calls = []
        def handle(request):
            calls.append(request)
            self.assertEqual(str(request.url), "https://api.groq.com/openai/v1/chat/completions")
            self.assertEqual(request.headers["Authorization"], "Bearer fake-test-only-key")
            payload = json.loads(request.content)
            self.assertEqual(payload["model"], "openai/gpt-oss-20b")
            self.assertEqual(payload["messages"][0]["role"], "system")
            self.assertEqual(payload["max_completion_tokens"], 2048)
            return httpx.Response(200, json={"choices":[{"message":{"content":"Fictional HR response."}}]})
        make_client = httpx.AsyncClient
        def factory(**kwargs):
            return make_client(transport=httpx.MockTransport(handle), **kwargs)
        with patch.dict(os.environ, {"WORKFORCE_AI_PROVIDER":"groq","GROQ_API_KEY":"fake-test-only-key","GROQ_MODEL":"openai/gpt-oss-20b"}, clear=True):
            self.assertNotIn("fake-test-only-key",repr(provider_settings()))
            with patch("llm_client.httpx.AsyncClient",side_effect=factory):
                result=await LLMClient().generate("System","Question")
            self.assertEqual(result,"Fictional HR response.")
            self.assertEqual(len(calls),1)

    async def test_provider_failure_does_not_leak(self):
        make_client = httpx.AsyncClient
        for status in (401, 404, 429, 500, 503):
            with self.subTest(status=status):
                def factory(**kwargs):
                    return make_client(transport=httpx.MockTransport(lambda _:httpx.Response(status,json={"error":"sensitive-provider-detail"})), **kwargs)
                with patch.dict(os.environ, {"WORKFORCE_AI_PROVIDER":"groq","GROQ_API_KEY":"fake-test-only-key"},clear=True):
                    with patch("llm_client.httpx.AsyncClient",side_effect=factory):
                        with self.assertRaisesRegex(RuntimeError,"^AI provider request failed$"):
                            await LLMClient().generate("System","Question")

    async def test_provider_selection(self):
        cases=[("groq","GROQ_API_KEY","api.groq.com"),("openai","OPENAI_API_KEY","api.openai.com"),("xai","XAI_API_KEY","api.x.ai")]
        for provider,key,host in cases:
            with patch.dict(os.environ, {"WORKFORCE_AI_PROVIDER":provider,key:"fake-test-only-key"},clear=True):
                self.assertEqual(provider_settings().provider,provider)
                self.assertEqual(httpx.URL(provider_settings().url).host,host)
        with patch.dict(os.environ, {"WORKFORCE_AI_PROVIDER":"groq","OPENAI_API_KEY":"wrong-provider"},clear=True):
            with self.assertRaises(RuntimeError): provider_settings()


class EndpointTest(unittest.TestCase):
    def test_groq_routes_and_roles(self):
        with tempfile.TemporaryDirectory() as d, patch.dict(os.environ, {
            "WORKFORCE_AI_ENABLED":"1","WORKFORCE_AI_PROVIDER":"groq","GROQ_API_KEY":"fake-test-only-key"
        }):
            client=TestClient(create_app(SQLiteStore(d+"/state.sqlite"), "local-test-secret-only-123456789abcdef", "local-test-password-42"))
            def login(role):
                r=client.post("/api/auth/login",json={"email":role+"@example.test","password":"local-test-password-42"})
                self.assertEqual(r.status_code,200)
                return {"Authorization":"Bearer "+r.json()["access_token"]}
            employee,hr=login("employee"),login("hr")
            calls=[]
            async def generate(self,system,user):
                calls.append(user)
                return "Mocked fictional response."
            with patch.object(LLMClient,"generate",generate):
                self.assertEqual(client.post("/api/ai/chat",json={"question":"Leave policy?"}).status_code,401)
                self.assertEqual(client.post("/api/ai/report",headers=employee).status_code,403)
                self.assertEqual(client.post("/api/ai/draft",headers=employee,json={"content_type":"email","instructions":"Fictional"}).status_code,403)
                self.assertEqual(client.post("/api/ai/chat",headers=employee,json={"question":"Leave policy?"}).json(),{"response":"Mocked fictional response."})
                self.assertEqual(client.post("/api/ai/report",headers=hr).json(),{"report":"Mocked fictional response."})
                self.assertEqual(client.post("/api/ai/draft",headers=hr,json={"content_type":"email","instructions":"Fictional"}).json(),{"draft":"Mocked fictional response."})
                self.assertEqual(len(calls),3)
                self.assertNotIn("employee@example.test",calls[1])
            with patch.dict(os.environ,{"GROQ_API_KEY":""}):
                self.assertEqual(client.post("/api/ai/chat",headers=employee,json={"question":"Leave policy?"}).status_code,503)

if __name__ == "__main__":
    unittest.main()
