from llm_client import LLMClient
from prompts.chatbot import SYSTEM_PROMPT, build_chatbot_prompt

llm = LLMClient()


async def chat_with_employee(question, context=""):
    user_prompt = build_chatbot_prompt(question, context)

    response = await llm.generate(
        SYSTEM_PROMPT,
        user_prompt
    )

    return response