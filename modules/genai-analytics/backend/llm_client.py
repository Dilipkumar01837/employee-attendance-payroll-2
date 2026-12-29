"""Server-only provider client for the integrated academic HR workspace."""
import os
from dataclasses import dataclass, field

import httpx
from dotenv import load_dotenv

load_dotenv()

# Fixed HTTPS service URLs: no user-provided base URLs or credential forwarding.
PROVIDERS = {
    "openai": ("OPENAI_API_KEY", "OPENAI_MODEL", "gpt-4.1-mini", "https://api.openai.com/v1/chat/completions"),
    "groq": ("GROQ_API_KEY", "GROQ_MODEL", "openai/gpt-oss-20b", "https://api.groq.com/openai/v1/chat/completions"),
    "xai": ("XAI_API_KEY", "XAI_MODEL", "grok-4.7", "https://api.x.ai/v1/chat/completions"),
}


@dataclass(frozen=True)
class ProviderSettings:
    provider: str
    model: str
    url: str
    key: str = field(repr=False)


def provider_settings():
    provider = os.environ.get("WORKFORCE_AI_PROVIDER", "openai").strip().lower()
    if provider not in PROVIDERS:
        raise RuntimeError("Unsupported AI provider")
    key_env, model_env, default_model, url = PROVIDERS[provider]
    key = os.environ.get(key_env, "").strip()
    if not key:
        raise RuntimeError("Selected AI provider is not configured")
    model = os.environ.get(model_env, default_model).strip()
    if not model:
        raise RuntimeError("Selected AI model is not configured")
    return ProviderSettings(provider, model, url, key)


class LLMClient:
    async def generate(self, system_prompt, user_prompt):
        settings = provider_settings()
        body = {
            "model": settings.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.3,
            "max_completion_tokens": 2048,
        }
        if settings.provider == "xai":
            # xAI supports max_tokens on the Chat Completions endpoint.
            body["max_tokens"] = body.pop("max_completion_tokens")
        try:
            async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
                response = await client.post(
                    settings.url,
                    headers={"Authorization": "Bearer " + settings.key},
                    json=body,
                )
                response.raise_for_status()
                result = response.json()["choices"][0]["message"]["content"]
                if not isinstance(result, str) or not result.strip():
                    raise ValueError("Empty model response")
                return result.strip()
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
            # Provider payloads and headers may contain sensitive details.
            raise RuntimeError("AI provider request failed") from None
