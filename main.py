import asyncio
import json
import time
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sse_starlette.sse import EventSourceResponse

app = FastAPI(title="CryptoPulse Backend API", version="2.0")

# Enable CORS for the React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def read_root():
    return {"status": "CryptoPulse Backend Online", "version": "2.0"}


async def mock_sslyze_scan_generator(domain: str):
    """
    Simulates the Sslyze scanning and Ecosystem generation process,
    yielding SSE events back to the client.
    """
    steps = [
        {"id": 1, "text": f"TLS handshake initiated — api.{domain}", "delay": 0.8},
        {"id": 2, "text": "Cipher suite negotiation captured", "delay": 1.5},
        {"id": 3, "text": "Certificate chain extracted — RSA-2048", "delay": 2.2},
        {"id": 4, "text": "Subdomain scan — 47 endpoints discovered", "delay": 3.5},
        {"id": 5, "text": "Algorithm footprint mapping...", "delay": 5.0},
        {"id": 6, "text": "Certificate Transparency log search...", "delay": 6.5},
        {"id": 7, "text": "Ecosystem vendor mapping — NPCI, gateways...", "delay": 8.0},
        {"id": 8, "text": "Confidentiality Horizon calculation...", "delay": 9.5},
    ]

    start_time = time.time()
    for step in steps:
        target_time = start_time + step["delay"]
        now = time.time()
        if target_time > now:
            await asyncio.sleep(target_time - now)
        
        # Yield the message encoded for SSE
        yield {
            "event": "message",
            "id": str(step["id"]),
            "data": json.dumps({"step_id": step["id"], "text": step["text"]})
        }
        
    # Give a tiny buffer then close it
    await asyncio.sleep(1.5)
    
    yield {
        "event": "complete",
        "data": json.dumps({"status": "done"})
    }


@app.get("/api/scan/stream")
async def scan_stream(domain: str):
    return EventSourceResponse(mock_sslyze_scan_generator(domain))
