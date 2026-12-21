# ==========================================
# 1. Import required libraries
# ==========================================

from pathlib import Path
from uuid import uuid4
import os

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, ConfigDict


# ==========================================
# 2. Load configuration
# ==========================================

BASE_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR / ".env", interpolate=False)

N8N_USERNAME = os.getenv("N8N_USERNAME")
N8N_PASSWORD = os.getenv("N8N_PASSWORD")

TUTOR_URL = os.getenv("N8N_TUTOR_URL")
RETRIEVAL_URL = os.getenv("N8N_RETRIEVAL_URL")
JOURNAL_URL = os.getenv("N8N_JOURNAL_URL")


# ==========================================
# 3. Initialize FastAPI
# ==========================================

app = FastAPI(
    title="Math Buddy API",
    description="AI-powered personal mathematics learning assistant",
    version="1.0"
)

app.mount(
    "/static",
    StaticFiles(directory=BASE_DIR / "static"),
    name="static"
)


# ==========================================
# 4. Define incoming data structures
# ==========================================

class ChatRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=4000)
    session_id: str = Field(
        default_factory=lambda: str(uuid4()),
        min_length=1,
        max_length=100
    )


class JournalEntry(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    grade: int = Field(ge=6, le=12)
    subject: str = Field(min_length=1, max_length=100)
    chapter: str = Field(min_length=1, max_length=200)
    topic: str = Field(min_length=1, max_length=200)
    learned: str = Field(min_length=1, max_length=10000)
    challenges: str = Field(default="", max_length=3000)
    techniques: str = Field(default="", max_length=3000)
    reference_link: str = Field(default="", max_length=2000)
    confidence_level: str = Field(min_length=1, max_length=100)


# ==========================================
# 5. Common function to communicate with n8n
# ==========================================

async def call_n8n(url, payload):

    if not url or not N8N_USERNAME or not N8N_PASSWORD:
        raise HTTPException(
            status_code=500,
            detail="Missing n8n configuration in .env"
        )

    # Restrict requests to our local n8n server
    if not url.startswith((
        "http://localhost:5678/webhook/",
        "http://127.0.0.1:5678/webhook/"
    )):
        raise HTTPException(
            status_code=500,
            detail="Invalid local n8n webhook URL"
        )

    try:
        async with httpx.AsyncClient(
            timeout=60.0,
            trust_env=False
        ) as client:

            response = await client.post(
                url,
                json=payload,
                auth=(N8N_USERNAME, N8N_PASSWORD)
            )

            response.raise_for_status()

            try:
                return response.json()
            except ValueError:
                return response.text

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="The n8n workflow timed out"
        )

    except httpx.HTTPStatusError as error:
        raise HTTPException(
            status_code=502,
            detail=f"n8n returned HTTP {error.response.status_code}"
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Unable to connect to n8n"
        )


# ==========================================
# 6. Extract the AI response
# ==========================================

def extract_answer(result):

    if isinstance(result, list) and result:
        result = result[0]

    if isinstance(result, dict):
        result = result.get("output") or result.get("text")

    if isinstance(result, str) and result.strip():
        return result.strip()

    raise HTTPException(
        status_code=502,
        detail="No readable AI response received"
    )


# ==========================================
# 7. Application home page
# ==========================================

@app.get("/")
def home():
    return FileResponse(BASE_DIR / "static" / "index.html")


# ==========================================
# 8. Health check
# ==========================================

@app.get("/api/health")
def health_check():
    return {
        "status": "running",
        "application": "Math Buddy",
        "version": "1.0",
        "tutor_configured": bool(TUTOR_URL),
        "retrieval_configured": bool(RETRIEVAL_URL),
        "journal_configured": bool(JOURNAL_URL),
        "credentials_configured": bool(
            N8N_USERNAME and N8N_PASSWORD
        )
    }


# ==========================================
# 9. AI Tutor endpoint
# ==========================================

@app.post("/api/tutor")
async def tutor(request: ChatRequest):

    payload = {
        "action": "sendMessage",
        "sessionId": request.session_id,
        "chatInput": request.message
    }

    result = await call_n8n(TUTOR_URL, payload)

    return {
        "answer": extract_answer(result),
        "session_id": request.session_id
    }


# ==========================================
# 10. Ask My Journal endpoint
# ==========================================

@app.post("/api/ask-journal")
async def ask_journal(request: ChatRequest):

    payload = {
        "action": "sendMessage",
        "sessionId": request.session_id,
        "chatInput": request.message
    }

    result = await call_n8n(RETRIEVAL_URL, payload)

    return {
        "answer": extract_answer(result),
        "session_id": request.session_id
    }


# ==========================================
# 11. Submit journal entry
# ==========================================

@app.post("/api/journal")
async def submit_journal(entry: JournalEntry):

    result = await call_n8n(
        JOURNAL_URL,
        entry.model_dump()
    )

    if isinstance(result, list) and result:
        result = result[0]

    if not isinstance(result, dict):
        raise HTTPException(
            status_code=502,
            detail="Unexpected journal response"
        )

    metadata = result.get("metadata") or {}
    journal_id = metadata.get("journal_id")

    if not journal_id:
        raise HTTPException(
            status_code=502,
            detail="Journal storage could not be confirmed"
        )

    return {
        "success": True,
        "message": "Journal entry saved successfully!",
        "journal_id": journal_id
    }