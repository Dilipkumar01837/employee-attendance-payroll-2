import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

class LLMClient:

    def __init__(self):
        api_key = os.getenv("GEMINI_API_KEY")
        self.model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is missing from backend/.env")

        self.client = genai.Client(api_key=api_key)

    async def generate(self, system_prompt: str, user_prompt: str) -> str:

        try:
            response = self.client.models.generate_content(
                model=self.model,
                contents=[
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": (
                                    f"Instructions:\n{system_prompt}\n\n"
                                    f"User request:\n{user_prompt}"
                                )
                            }
                        ]
                    }
                ]
            )

            result = response.text

            if not result:
                raise RuntimeError("Gemini returned an empty response.")

            return result.strip()

        except Exception as error:
            print(
                "GEMINI ERROR:",
                type(error).__name__,
                str(error)
            )
            raise RuntimeError(
                f"Gemini request failed: {type(error).__name__}: {error}"
            ) from error


llm_client = LLMClient()