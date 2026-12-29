import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from analytics.aggregate_service import calculate_analytics
from services.chatbot_service import chat_with_employee
from services.report_service import generate_hr_report
from services.content_service import generate_hr_content


# Logging configuration
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("workforce_ai")


app = FastAPI(
    title="WorkForce AI",
    description="Generative AI and HR Analytics Services",
    version="1.0.0"
)


# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Request models with input validation

class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    context: str = Field(default="", max_length=5000)

    @field_validator("question")
    @classmethod
    def validate_question(cls, value):
        if not value.strip():
            raise ValueError("Question cannot be empty.")
        return value.strip()


class ReportRequest(BaseModel):
    data: dict = Field(min_length=1)


class ContentRequest(BaseModel):
    content_type: str = Field(min_length=1, max_length=100)
    instructions: str = Field(min_length=1, max_length=2000)

    @field_validator("content_type", "instructions")
    @classmethod
    def validate_text(cls, value):
        if not value.strip():
            raise ValueError("This field cannot be empty.")
        return value.strip()


# Home endpoint

@app.get("/")
def home():
    return {
        "message": "WorkForce AI Backend is Running"
    }


# AI Chatbot endpoint

@app.post("/api/ai/chat")
async def chatbot(request: ChatRequest):
    try:
        response = await chat_with_employee(
            request.question,
            request.context
        )
        return {"response": response}

    except Exception:
        logger.exception("CHATBOT ERROR")
        raise HTTPException(
            status_code=503,
            detail="Chatbot service unavailable. Check backend logs."
        )


# HR Report generation endpoint

@app.post("/api/ai/report")
async def report(request: ReportRequest):
    try:
        result = await generate_hr_report(request.data)
        return {"report": result}

    except Exception:
        logger.exception("REPORT GENERATION ERROR")
        raise HTTPException(
            status_code=503,
            detail="Report generation unavailable. Check backend logs."
        )


# HR Content generation endpoint

@app.post("/api/ai/draft")
async def content(request: ContentRequest):
    try:
        result = await generate_hr_content(
            request.content_type,
            request.instructions
        )
        return {"draft": result}

    except Exception:
        logger.exception("CONTENT GENERATION ERROR")
        raise HTTPException(
            status_code=503,
            detail="Content generation unavailable. Check backend logs."
        )


# HR Analytics endpoint

@app.post("/api/analytics/summary")
def analytics_summary(data: dict):
    try:
        return calculate_analytics(data)

    except Exception:
        logger.exception("ANALYTICS ERROR")
        raise HTTPException(
            status_code=400,
            detail="Analytics calculation failed."
        )