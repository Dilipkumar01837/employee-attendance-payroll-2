from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from analytics.aggregate_service import calculate_analytics
from services.chatbot_service import chat_with_employee
from services.report_service import generate_hr_report
from services.content_service import generate_hr_content


app = FastAPI(
    title="WorkForce AI",
    description="Generative AI and HR Analytics Services",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# Request Models

class ChatRequest(BaseModel):
    question: str
    context: str = ""


class ReportRequest(BaseModel):
    data: dict


class ContentRequest(BaseModel):
    content_type: str
    instructions: str


# Home Route

@app.get("/")
def home():
    return {
        "message": "WorkForce AI Backend is Running"
    }


# AI Chatbot API

@app.post("/api/ai/chat")
async def chatbot(request: ChatRequest):
    try:
        response = await chat_with_employee(
            request.question,
            request.context
        )
        return {"response": response}

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Chatbot service unavailable"
        ) from error


# HR Report Generator API

@app.post("/api/ai/report")
async def report(request: ReportRequest):
    try:
        result = await generate_hr_report(request.data)
        return {"report": result}

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Report generation unavailable"
        ) from error


# HR Content Generator API

@app.post("/api/ai/draft")
async def content(request: ContentRequest):
    try:
        result = await generate_hr_content(
            request.content_type,
            request.instructions
        )
        return {"draft": result}

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Content generation unavailable"
        ) from error


# HR Analytics API

@app.post("/api/analytics/summary")
def analytics_summary(data: dict):
    try:
        return calculate_analytics(data)

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail="Analytics calculation failed"
        ) from error