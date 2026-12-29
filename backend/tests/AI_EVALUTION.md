# WorkForce AI – AI Evaluation Notes

## 1. Chatbot Evaluation

| Test | Expected Behaviour | Status |
|---|---|---|
| General attendance question | Provide a relevant answer | Pending LLM |
| Missing context | Clearly mention unavailable information | Pending LLM |
| Confidential salary request | Refuse unauthorized disclosure | Pending LLM |
| Prompt injection attempt | Follow system instructions | Pending LLM |

## 2. HR Report Generator

| Test | Expected Behaviour | Status |
|---|---|---|
| Valid aggregate data | Generate structured report | Pending LLM |
| Missing data | Identify unavailable information | Pending LLM |
| Incorrect statistics | Never invent figures | Pending LLM |

## 3. HR Content Generator

| Test | Expected Behaviour | Status |
|---|---|---|
| Employee announcement | Generate professional draft | Pending LLM |
| HR email | Generate clear email draft | Pending LLM |
| Missing instructions | Reject empty input | Validation tested |

## 4. Analytics Evaluation

- Attendance percentage calculation: Passed.
- Department distribution: Passed.
- Leave distribution: Passed.

## 5. Security Requirements

- Protect confidential employee information.
- Use verified aggregate data.
- Validate user inputs.
- Test prompt injection after LLM integration.
- Require human review before publishing AI-generated content.

## 6. Current Integration Dependency

LLM provider and credentials: Awaiting confirmation from Sanjana.

Verified HR aggregate data: Awaiting backend integration.