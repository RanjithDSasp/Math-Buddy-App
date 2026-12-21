# Math Buddy

Math Buddy is a FastAPI app for math tutoring and journal searches. It connects to three n8n workflows.

## Run locally on Windows

In PowerShell, from the project folder, run

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Fill in the n8n credentials and workflow URLs in your local `.env`. Keep real values out of `.env.example` and Git.

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Open http://127.0.0.1:8000 in your browser.
