from llm_client import LLMClient
from prompts.report import SYSTEM_PROMPT, build_report_prompt

llm = LLMClient()


async def generate_hr_report(data: dict):
    user_prompt = build_report_prompt(data)

    response = await llm.generate(
        SYSTEM_PROMPT,
        user_prompt
    )

    return response