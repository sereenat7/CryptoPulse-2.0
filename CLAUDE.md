# CryptoPulse — Claude Agent Instructions

## MANDATORY: Read the Index First

Before making **any** change to this codebase, you MUST:

1. **Read `index.md`** — the complete file-by-file inventory of the project
2. Find the exact file(s) relevant to the task
3. Read only those files before editing

This reduces unnecessary context usage and prevents editing the wrong file.

```
# Always start with:
Read index.md → identify relevant files → read those files → make changes
```

---

## Project Summary

**CryptoPulse** — Quantum-readiness assessment platform for PNB Bank (air-gapped, offline deployment).

- **Backend**: FastAPI in `main.py` (~6500 lines)
- **Scanner**: `scanner/` — TLS, VPN, API, HTTP, DNS scanning
- **ML Model**: XGBoost in `scanner/ml_model.py` (12 features, 96% accuracy)
- **Connectors**: `scanner/connectors/` — 8 internal system connectors
- **Database**: SQLite via `db/local_db.py` (no Supabase)
- **Auth**: Local JWT via `db/auth.py` (no Supabase)
- **Frontend**: React + Vite in `src/`
- **Config**: `config/connectors.yaml`, `config/asset_inventory.json`

---

## Critical Rules

### Domain Names
- PNB's domain is **`pnb.bank.in`** — never use `pnb.co.in` or `pnbindia.in`
- Check `index.md` → "Domain Names in Use" section for all locations

### No External APIs
This is an **offline/air-gapped** deployment. Never add calls to:
- Shodan, Censys, URLScan.io
- OpenAI, Gemini, Anthropic (external)
- Supabase (any endpoint)
- Any external analytics or telemetry

LLM = Ollama only. DB = SQLite only. Auth = local JWT only.

### scanner/__init__.py Import Chain
`scanner/__init__.py` eagerly imports the full scanner package. When running standalone scripts (like `train_model.py`), import directly from the file rather than via the `scanner` package to avoid requiring all deps. See `scanner/train_model.py` for the pattern.

### ML Model
- Trained model lives in `models/` — never commit large binary changes unless intentional
- To retrain: `python3 scanner/train_model.py` (run directly, not `python3 -m scanner.train_model`)
- Feature names are fixed — changing them requires retraining

### Frontend API Calls
All frontend API calls go through `src/lib/api.js` using `apiFetch()` which automatically adds JWT auth headers. Never use raw `fetch()` for authenticated endpoints.

---

## Update the Index After Changes

After making **any** of the following changes, update `index.md` accordingly:

| Change Type | What to Update in index.md |
|---|---|
| New file added | Add entry to the appropriate section |
| File deleted | Remove entry |
| File renamed/moved | Update path in all references |
| New API endpoint added | Update "API Endpoints" table |
| New env variable added | Update "Environment Variables" table |
| Domain/URL changed | Update "Domain Names in Use" section |
| New connector added | Update `scanner/connectors/` section |
| New frontend page/component | Update relevant section |
| Requirements changed | Update relevant file entry |
| New config key added | Update config file entry |

Keep descriptions in `index.md` accurate and concise (2-4 sentences per file).

---

## Common File Locations

| Need to... | Look at... |
|---|---|
| Add an API endpoint | `main.py` (find nearby related endpoint) |
| Change scan pipeline | `scanner/pipeline.py` or `real_scan_pipeline` in `main.py` |
| Change ML features/model | `scanner/ml_model.py`, `scanner/ml_training.py` |
| Add a connector | `scanner/connectors/`, `config/connectors.yaml` |
| Change DB schema | `db/local_db.py` |
| Change auth logic | `db/auth.py` |
| Add a frontend page | `src/pages/`, wire in `src/App.jsx` |
| Add a frontend component | `src/components/` |
| Change API client | `src/lib/api.js` |
| Change scoring | `scanner/qms_engine.py` |
| Change risk findings | `scanner/risk_scorer.py` |
| Change CBOM output | `scanner/cbom_generator.py` |
| Change PDF report | `scanner/pdf_generator.py` |
| Change translations | `src/i18n/en.json`, `src/i18n/hi.json` |
| Change connector config | `config/connectors.yaml` |
| Change asset inventory | `config/asset_inventory.json` |
