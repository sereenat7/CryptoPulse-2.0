# CryptoPulse
## Quantum Migration Readiness Intelligence Platform (India Banking)

CryptoPulse helps banks assess quantum migration readiness and ecosystem cryptographic risk by scanning TLS/certificate properties and producing migration-focused intelligence (QMS scoring, confidentiality horizon timing, and migration planning).

For detailed background:
- `NON_TECHNICAL_README_v2.md` (narrative overview)
- `TECHNICAL_README_v2.md` (architecture + technical reference)

## What You Get
- TLS/certificate scanning and a **Quantum Migration Score (QMS)** (0-100)
- **Confidentiality Horizon** estimates (HNDL risk timing)
- Ecosystem mapping and a weighted **Ecosystem Cryptographic Risk Graph**
- Output for dashboard/reporting (including CBOM-style exports)

## Quick Start

### Option A: Docker Compose
1. Copy environment config:
   - Copy `.env.example` to `.env` (fill in values you need)
2. Start the stack:
   - `docker compose up --build`
3. Backend runs as:
   - `uvicorn main:app --host 0.0.0.0 --port 8000`

### Option B: Run locally
Backend (FastAPI):
1. `python -m venv .venv`
2. `pip install -r requirements.txt`
3. `uvicorn main:app --reload --port 8000`

Frontend (React/Vite):
1. `npm install`
2. `npm run dev`

Worker (Celery, if enabled):
- `celery -A workers.celery_app worker --loglevel=info --queues=scans,quick_scans,osint`

## Environment Variables (high-level)
Common variables used by backend/worker:
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (optional)
- `URLSCAN_API_KEY`, `SHODAN_API_KEY`, `CENSYS_PAT` (OSINT integrations)
- `OPENAI_API_KEY` (optional)
- `REDIS_URL` (e.g. `redis://redis:6379/0`)

## Notes
- Don't commit secrets; keep `.env` out of git.
- Treat scan cache files (for example under `.scan_cache/`) as local artifacts unless you explicitly want versioned outputs.
