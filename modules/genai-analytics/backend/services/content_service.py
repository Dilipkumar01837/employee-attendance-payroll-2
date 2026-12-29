from llm_client import LLMClient
from prompts.content import SYSTEM_PROMPT, build_content_prompt

llm = LLMClient()


async def generate_hr_content(content_type, instructions):
    user_prompt = build_content_prompt(
        content_type,
        instructions
    )

    response = await llm.generate(
        SYSTEM_PROMPT,
        user_prompt
    )

    return response