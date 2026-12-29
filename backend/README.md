# WorkForce AI – Generative AI and Analytics

## Overview
This module provides AI-powered employee assistance and HR analytics for WorkForce AI.

## Technologies
- Python
- FastAPI
- React
- TypeScript
- Recharts
- Pydantic
- Configurable LLM client

## Features
1. HR Analytics Dashboard
2. AI Employee Chatbot
3. HR Report Generator
4. HR Content Generator

## Backend API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | / | Backend health check |
| POST | /api/ai/chat | Employee chatbot |
| POST | /api/ai/report | HR report generation |
| POST | /api/ai/draft | HR content generation |
| POST | /api/analytics/summary | Aggregate analytics |

## Testing

Run backend tests:

```bash
python -m unittest discover -s tests -v
```

Current automated tests cover:
- Attendance percentage
- Department distribution
- Leave distribution
- Empty chatbot questions
- Empty content instructions
- Empty report data

## Security
- Input validation using Pydantic.
- Aggregate analytics rather than individual employee records.
- AI-generated content requires human review.
- Environment secrets must not be committed to Git.

## Configuration
LLM provider configuration is pending confirmation from the integration team.

## Current Limitations
- Real LLM responses are not yet configured.
- Verified HR data integration is pending.
- Final integration testing is pending.

## Ownership
Generative AI and Analytics – Vanishree