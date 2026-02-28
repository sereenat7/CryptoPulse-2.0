import asyncio
import json
import time
import hashlib
import random
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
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

# ============================================================================
# IN-MEMORY DATA STORES (Replace with Supabase in production)
# ============================================================================

# Stores active and completed scans
SCAN_STORE: Dict[str, Dict[str, Any]] = {}

# Watchers count per scan
WATCHERS_STORE: Dict[str, int] = {}

# Pre-seeded bank data for leaderboard
BANK_DATA = [
    {"id": "hdfc", "name": "HDFC Bank", "domain": "hdfcbank.com", "bankQms": 78, "ecosystemQms": 52, "trend": "up"},
    {"id": "icici", "name": "ICICI Bank", "domain": "icicibank.com", "bankQms": 74, "ecosystemQms": 48, "trend": "up"},
    {"id": "sbi", "name": "State Bank of India", "domain": "sbi.co.in", "bankQms": 65, "ecosystemQms": 39, "trend": "stable"},
    {"id": "axis", "name": "Axis Bank", "domain": "axisbank.com", "bankQms": 72, "ecosystemQms": 45, "trend": "up"},
    {"id": "kotak", "name": "Kotak Mahindra", "domain": "kotak.com", "bankQms": 76, "ecosystemQms": 51, "trend": "up"},
    {"id": "yesbank", "name": "Yes Bank", "domain": "yesbank.in", "bankQms": 58, "ecosystemQms": 32, "trend": "down"},
    {"id": "pnb", "name": "Punjab National Bank", "domain": "pnbindia.in", "bankQms": 52, "ecosystemQms": 28, "trend": "stable"},
    {"id": "bob", "name": "Bank of Baroda", "domain": "bankofbaroda.in", "bankQms": 55, "ecosystemQms": 30, "trend": "up"},
    {"id": "idfc", "name": "IDFC First Bank", "domain": "idfcfirstbank.com", "bankQms": 68, "ecosystemQms": 42, "trend": "up"},
    {"id": "induslnd", "name": "IndusInd Bank", "domain": "indusind.com", "bankQms": 62, "ecosystemQms": 38, "trend": "stable"},
    {"id": "federal", "name": "Federal Bank", "domain": "federalbank.co.in", "bankQms": 59, "ecosystemQms": 35, "trend": "up"},
    {"id": "rbl", "name": "RBL Bank", "domain": "rblbank.com", "bankQms": 54, "ecosystemQms": 31, "trend": "stable"},
    {"id": "idbi", "name": "IDBI Bank", "domain": "idbibank.in", "bankQms": 48, "ecosystemQms": 26, "trend": "down"},
    {"id": "canara", "name": "Canara Bank", "domain": "canarabank.com", "bankQms": 50, "ecosystemQms": 27, "trend": "stable"},
    {"id": "union", "name": "Union Bank", "domain": "unionbankofindia.co.in", "bankQms": 47, "ecosystemQms": 24, "trend": "down"},
    {"id": "boi", "name": "Bank of India", "domain": "bankofindia.co.in", "bankQms": 46, "ecosystemQms": 25, "trend": "stable"},
    {"id": "iob", "name": "Indian Overseas Bank", "domain": "iob.in", "bankQms": 42, "ecosystemQms": 22, "trend": "down"},
    {"id": "central", "name": "Central Bank of India", "domain": "centralbankofindia.co.in", "bankQms": 44, "ecosystemQms": 23, "trend": "stable"},
    {"id": "uco", "name": "UCO Bank", "domain": "ucobank.com", "bankQms": 41, "ecosystemQms": 21, "trend": "down"},
    {"id": "psb", "name": "Punjab & Sind Bank", "domain": "psbindia.com", "bankQms": 38, "ecosystemQms": 19, "trend": "stable"},
]

# Vendor ecosystem data
VENDOR_DATA = [
    {"name": "OTP-Gateway-X", "qms": 18, "tier": "critical", "sharedBanks": 6, "role": "Authentication"},
    {"name": "KYC Provider Y", "qms": 34, "tier": "at-risk", "sharedBanks": 4, "role": "Identity Verification"},
    {"name": "Payment Switch Z", "qms": 52, "tier": "challenging", "sharedBanks": 3, "role": "Payment Processing"},
    {"name": "NPCI Gateway", "qms": 45, "tier": "challenging", "sharedBanks": 12, "role": "UPI Infrastructure"},
    {"name": "SMS Provider A", "qms": 28, "tier": "at-risk", "sharedBanks": 8, "role": "Communication"},
]


# ============================================================================
# MODELS
# ============================================================================

class ScanRequest(BaseModel):
    domain: str
    email: Optional[str] = None

class BankCheckRequest(BaseModel):
    bankId: str
    email: Optional[str] = None


# ============================================================================
# QMS CALCULATION (Quantum Migration Score)
# ============================================================================

def calculate_qms(tls_config: Dict) -> int:
    """
    Calculate QMS based on weighted factors:
    - TLS version: 25%
    - Key exchange algorithm: 25%
    - Public key algorithm: 20%
    - Certificate rotation frequency: 15%
    - Cipher hygiene: 15%
    """
    score = 0
    
    # TLS Version (25 points)
    tls_version = tls_config.get("tls_version", "1.2")
    if tls_version == "1.3":
        score += 25
    elif tls_version == "1.2":
        score += 15
    else:
        score += 5
    
    # Key Exchange (25 points)
    kex = tls_config.get("key_exchange", "RSA")
    if kex in ["X25519", "X448"]:
        score += 25
    elif kex in ["ECDHE"]:
        score += 20
    elif kex == "DHE":
        score += 12
    else:
        score += 5
    
    # Public Key Algorithm (20 points)
    pka = tls_config.get("public_key_algo", "RSA-2048")
    if "4096" in pka or "P-384" in pka:
        score += 20
    elif "P-256" in pka or "3072" in pka:
        score += 15
    elif "2048" in pka:
        score += 10
    else:
        score += 5
    
    # Certificate Rotation (15 points)
    rotation_days = tls_config.get("cert_rotation_days", 365)
    if rotation_days <= 90:
        score += 15
    elif rotation_days <= 180:
        score += 10
    elif rotation_days <= 365:
        score += 5
    else:
        score += 2
    
    # Cipher Hygiene (15 points)
    deprecated = tls_config.get("deprecated_ciphers", 0)
    if deprecated == 0:
        score += 15
    elif deprecated <= 2:
        score += 10
    elif deprecated <= 5:
        score += 5
    else:
        score += 2
    
    return min(score, 100)


def get_tier(qms: int) -> str:
    """Get migration tier from QMS score"""
    if qms >= 80:
        return "migration-ready"
    elif qms >= 60:
        return "moderate"
    elif qms >= 40:
        return "challenging"
    elif qms >= 20:
        return "at-risk"
    return "critical"


def calculate_confidentiality_horizon(qms: int) -> Dict:
    """
    Calculate when different data types become vulnerable
    Formula: Year = 2025 + (QMS / 10)
    """
    base_year = 2025
    offset = qms / 10
    
    return {
        "loanSignatures": int(base_year + offset - 2) if qms < 80 else "SAFE",
        "kycDocuments": int(base_year + offset) if qms < 70 else "SAFE",
        "upiTransactions": int(base_year + offset) if qms < 70 else "SAFE",
        "sessionKeys": "SAFE"  # Ephemeral keys are always safe
    }


# ============================================================================
# API ENDPOINTS
# ============================================================================

@app.get("/")
def read_root():
    return {"status": "CryptoPulse Backend Online", "version": "2.0"}


@app.get("/api/banks")
def get_all_banks():
    """Get all banks for the leaderboard"""
    sorted_banks = sorted(BANK_DATA, key=lambda x: x["bankQms"], reverse=True)
    return {
        "banks": sorted_banks,
        "industryAverage": {
            "bankQms": sum(b["bankQms"] for b in BANK_DATA) // len(BANK_DATA),
            "ecosystemQms": sum(b["ecosystemQms"] for b in BANK_DATA) // len(BANK_DATA)
        },
        "lastUpdated": datetime.now().isoformat()
    }


@app.get("/api/banks/{bank_id}")
def get_bank_details(bank_id: str):
    """Get detailed info for a specific bank"""
    bank = next((b for b in BANK_DATA if b["id"] == bank_id), None)
    if not bank:
        raise HTTPException(status_code=404, detail="Bank not found")
    
    # Add additional details
    bank_detail = {
        **bank,
        "tier": get_tier(bank["bankQms"]),
        "ecosystemTier": get_tier(bank["ecosystemQms"]),
        "confidentialityHorizon": calculate_confidentiality_horizon(bank["ecosystemQms"]),
        "hndlStatus": "OPEN" if bank["ecosystemQms"] < 60 else "MONITORED",
        "lastScan": (datetime.now() - timedelta(days=random.randint(1, 7))).isoformat(),
        "criticalVendor": random.choice(VENDOR_DATA[:3])
    }
    
    return bank_detail


@app.get("/api/leaderboard")
def get_leaderboard(limit: int = 10, sort_by: str = "bankQms"):
    """Get leaderboard with filtering options"""
    sorted_banks = sorted(BANK_DATA, key=lambda x: x.get(sort_by, 0), reverse=True)[:limit]
    
    return {
        "rankings": [
            {
                "rank": i + 1,
                **bank,
                "tier": get_tier(bank["bankQms"]),
                "ecosystemTier": get_tier(bank["ecosystemQms"])
            }
            for i, bank in enumerate(sorted_banks)
        ],
        "totalBanks": len(BANK_DATA),
        "lastUpdated": datetime.now().isoformat()
    }


# ============================================================================
# SCANNING ENDPOINTS WITH SSE
# ============================================================================

def generate_scan_id(domain: str) -> str:
    """Generate a unique scan ID"""
    timestamp = int(time.time())
    hash_input = f"{domain}-{timestamp}".encode()
    short_hash = hashlib.sha256(hash_input).hexdigest()[:8]
    return f"CP-2026-{short_hash.upper()}"


@app.post("/api/scan/start")
async def start_scan(request: ScanRequest):
    """Initialize a new scan and return the scan ID"""
    scan_id = generate_scan_id(request.domain)
    
    SCAN_STORE[scan_id] = {
        "scanId": scan_id,
        "domain": request.domain,
        "email": request.email,
        "status": "pending",
        "progress": 0,
        "startTime": datetime.now().isoformat(),
        "results": None
    }
    
    WATCHERS_STORE[scan_id] = 1
    
    return {
        "scanId": scan_id,
        "domain": request.domain,
        "status": "pending",
        "watchUrl": f"/scan/{scan_id}?domain={request.domain}"
    }


async def mock_scan_generator(scan_id: str, domain: str):
    """
    Simulates the comprehensive scanning pipeline:
    1. CT Log search
    2. Subdomain enumeration (subfinder)
    3. DNS resolution (dnsx)
    4. HTTP probing (httpx)
    5. TLS analysis (sslyze)
    6. Ecosystem mapping
    7. QMS calculation
    8. CBOM generation
    """
    steps = [
        {"id": 1, "text": f"[CT] Certificate Transparency log search for *.{domain}", "progress": 5, "delay": 0.8},
        {"id": 2, "text": "[CT] Found 47 certificates issued in last 90 days", "progress": 10, "delay": 1.5},
        {"id": 3, "text": f"[subfinder] Enumerating subdomains for {domain}", "progress": 15, "delay": 2.2},
        {"id": 4, "text": "[subfinder] Discovered: api, uat, payments, auth, cdn...", "progress": 22, "delay": 3.0},
        {"id": 5, "text": "[dnsx] Resolving 89 unique hostnames", "progress": 28, "delay": 3.5},
        {"id": 6, "text": "[dnsx] 76 hosts active, 13 NXDOMAIN", "progress": 35, "delay": 4.2},
        {"id": 7, "text": "[httpx] Probing HTTP/HTTPS endpoints", "progress": 42, "delay": 5.0},
        {"id": 8, "text": "[httpx] 412 live endpoints detected", "progress": 50, "delay": 5.8},
        {"id": 9, "text": f"[sslyze] TLS handshake — api.{domain}", "progress": 55, "delay": 6.5},
        {"id": 10, "text": "[sslyze] Cipher suite negotiation captured", "progress": 60, "delay": 7.2},
        {"id": 11, "text": "[sslyze] Certificate chain: RSA-2048 → SHA-256", "progress": 65, "delay": 7.8},
        {"id": 12, "text": "[analysis] Key exchange: ECDHE-RSA detected", "progress": 70, "delay": 8.5},
        {"id": 13, "text": "[ecosystem] Mapping vendor dependencies...", "progress": 75, "delay": 9.2},
        {"id": 14, "text": "[ecosystem] NPCI gateway connection identified", "progress": 80, "delay": 9.8},
        {"id": 15, "text": "[ecosystem] Third-party auth provider detected", "progress": 85, "delay": 10.5},
        {"id": 16, "text": "[QMS] Calculating Quantum Migration Score...", "progress": 90, "delay": 11.2},
        {"id": 17, "text": "[CBOM] Generating CycloneDX 1.5 inventory...", "progress": 95, "delay": 11.8},
        {"id": 18, "text": "[complete] Scan finished — preparing results", "progress": 100, "delay": 12.5},
    ]

    start_time = time.time()
    
    for step in steps:
        target_time = start_time + step["delay"]
        now = time.time()
        if target_time > now:
            await asyncio.sleep(target_time - now)
        
        # Update scan store
        if scan_id in SCAN_STORE:
            SCAN_STORE[scan_id]["progress"] = step["progress"]
            SCAN_STORE[scan_id]["status"] = "scanning"
        
        # Yield progress event
        yield {
            "event": "progress",
            "id": str(step["id"]),
            "data": json.dumps({
                "step_id": step["id"],
                "text": step["text"],
                "progress": step["progress"],
                "timestamp": datetime.now().strftime("%H:%M:%S"),
                "watchers": WATCHERS_STORE.get(scan_id, 1)
            })
        }
    
    # Generate final results
    await asyncio.sleep(0.5)
    
    base_qms = random.randint(55, 82)
    ecosystem_qms = base_qms - random.randint(18, 35)
    
    results = {
        "scanId": scan_id,
        "domain": domain,
        "scanDate": datetime.now().isoformat(),
        "bankQms": base_qms,
        "ecosystemQms": max(ecosystem_qms, 15),
        "tier": get_tier(base_qms),
        "ecosystemTier": get_tier(max(ecosystem_qms, 15)),
        "endpoints": {
            "total": 412,
            "api": 89,
            "web": 300,
            "legacy": 23
        },
        "tlsVersions": {
            "tls13": random.randint(25, 45),
            "tls12": random.randint(50, 70),
            "tls11": random.randint(0, 5)
        },
        "keyAlgorithms": {
            "rsa2048": random.randint(55, 75),
            "rsa4096": random.randint(5, 15),
            "ecdsaP384": random.randint(15, 30)
        },
        "vendors": random.sample(VENDOR_DATA, 3),
        "confidentialityHorizon": calculate_confidentiality_horizon(max(ecosystem_qms, 15)),
        "hndlStatus": "OPEN" if max(ecosystem_qms, 15) < 60 else "MONITORED"
    }
    
    # Store results
    if scan_id in SCAN_STORE:
        SCAN_STORE[scan_id]["status"] = "completed"
        SCAN_STORE[scan_id]["progress"] = 100
        SCAN_STORE[scan_id]["results"] = results
        SCAN_STORE[scan_id]["completedTime"] = datetime.now().isoformat()
    
    yield {
        "event": "complete",
        "data": json.dumps({
            "status": "done",
            "scanId": scan_id,
            "resultsUrl": f"/results/{scan_id}?domain={domain}"
        })
    }


@app.get("/api/scan/stream")
async def scan_stream(domain: str, scan_id: Optional[str] = None):
    """SSE endpoint for real-time scan progress"""
    if not scan_id:
        scan_id = generate_scan_id(domain)
        SCAN_STORE[scan_id] = {
            "scanId": scan_id,
            "domain": domain,
            "status": "scanning",
            "progress": 0,
            "startTime": datetime.now().isoformat()
        }
    
    return EventSourceResponse(mock_scan_generator(scan_id, domain))


@app.get("/api/scan/{scan_id}")
def get_scan_status(scan_id: str):
    """Get current scan status"""
    if scan_id not in SCAN_STORE:
        raise HTTPException(status_code=404, detail="Scan not found")
    return SCAN_STORE[scan_id]


@app.post("/api/scan/{scan_id}/watch")
def add_watcher(scan_id: str):
    """Increment watcher count for a scan"""
    if scan_id not in WATCHERS_STORE:
        WATCHERS_STORE[scan_id] = 0
    WATCHERS_STORE[scan_id] += 1
    return {"watchers": WATCHERS_STORE[scan_id]}


# ============================================================================
# RESULTS ENDPOINTS
# ============================================================================

@app.get("/api/results/{scan_id}")
def get_results(scan_id: str):
    """Get scan results by scan ID"""
    
    # Check if we have stored results
    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("results"):
        return SCAN_STORE[scan_id]["results"]
    
    # Generate mock results for any scan ID
    domain = scan_id.replace("CP-2026-", "").lower()
    base_qms = random.randint(55, 82)
    ecosystem_qms = base_qms - random.randint(18, 35)
    
    return {
        "scanId": scan_id,
        "domain": domain,
        "scanDate": datetime.now().isoformat(),
        "bankQms": base_qms,
        "ecosystemQms": max(ecosystem_qms, 15),
        "tier": get_tier(base_qms),
        "ecosystemTier": get_tier(max(ecosystem_qms, 15)),
        "endpoints": {"total": 412, "api": 89, "web": 300, "legacy": 23},
        "tlsVersions": {"tls13": 35, "tls12": 62, "tls11": 3},
        "keyAlgorithms": {"rsa2048": 68, "rsa4096": 12, "ecdsaP384": 20},
        "vendors": random.sample(VENDOR_DATA, 3),
        "confidentialityHorizon": calculate_confidentiality_horizon(max(ecosystem_qms, 15)),
        "hndlStatus": "OPEN"
    }


# ============================================================================
# CBOM (Cryptographic Bill of Materials) ENDPOINT
# ============================================================================

@app.get("/api/cbom/{scan_id}")
def get_cbom(scan_id: str):
    """Generate CycloneDX 1.5 CBOM for a scan"""
    
    results = get_results(scan_id)
    
    # CycloneDX 1.5 format
    cbom = {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "serialNumber": f"urn:uuid:{scan_id.lower()}",
        "version": 1,
        "metadata": {
            "timestamp": datetime.now().isoformat(),
            "tools": [
                {"vendor": "CryptoPulse", "name": "Scanner", "version": "2.0"}
            ],
            "component": {
                "type": "application",
                "name": results["domain"],
                "version": "current"
            }
        },
        "components": [
            {
                "type": "cryptographic-asset",
                "name": "TLS Configuration",
                "version": "1.3/1.2",
                "cryptoProperties": {
                    "assetType": "protocol",
                    "algorithmProperties": {
                        "primitive": "ae",
                        "parameterSetIdentifier": "AES-256-GCM"
                    }
                }
            },
            {
                "type": "cryptographic-asset",
                "name": "Certificate Key",
                "version": "RSA-2048",
                "cryptoProperties": {
                    "assetType": "certificate",
                    "algorithmProperties": {
                        "primitive": "pke",
                        "parameterSetIdentifier": "RSA-2048"
                    },
                    "certificateProperties": {
                        "subjectName": f"CN={results['domain']}",
                        "signatureAlgorithmRef": "sha256WithRSAEncryption"
                    }
                }
            },
            {
                "type": "cryptographic-asset",
                "name": "Key Exchange",
                "version": "ECDHE",
                "cryptoProperties": {
                    "assetType": "related-crypto-material",
                    "algorithmProperties": {
                        "primitive": "kex",
                        "curve": "P-256"
                    }
                }
            }
        ],
        "vulnerabilities": [
            {
                "id": "HNDL-2025-001",
                "description": "Harvest Now, Decrypt Later vulnerability due to non-PQC algorithms",
                "ratings": [{"severity": "high", "method": "other"}],
                "recommendation": "Migrate to ML-KEM (Kyber) for key exchange by 2027"
            }
        ],
        "extensions": {
            "cryptopulse": {
                "qms": {
                    "bank": results["bankQms"],
                    "ecosystem": results["ecosystemQms"]
                },
                "confidentialityHorizon": results["confidentialityHorizon"],
                "tier": results["tier"]
            }
        }
    }
    
    return cbom


# ============================================================================
# ALERT SIGNUP ENDPOINT
# ============================================================================

class AlertSignup(BaseModel):
    email: str
    bankId: Optional[str] = None
    domain: Optional[str] = None

@app.post("/api/alerts/signup")
def signup_for_alerts(request: AlertSignup):
    """Sign up for QMS change alerts"""
    # In production, this would store in database
    return {
        "success": True,
        "message": f"Alerts will be sent to {request.email}",
        "tracking": {
            "bankId": request.bankId,
            "domain": request.domain
        }
    }


# ============================================================================
# SHARE FUNCTIONALITY
# ============================================================================

@app.get("/api/share/{scan_id}")
def get_share_info(scan_id: str):
    """Get shareable information for a scan"""
    results = get_results(scan_id)
    
    share_text = f"""🔐 {results['domain']} Quantum Security Check

Bank QMS: {results['bankQms']}/100
Ecosystem QMS: {results['ecosystemQms']}/100

The real risk isn't the bank—it's their vendors.

Check your bank: https://cryptopulse.in"""
    
    return {
        "scanId": scan_id,
        "shareText": share_text,
        "whatsappUrl": f"https://wa.me/?text={share_text.replace(' ', '%20').replace('\n', '%0A')}",
        "twitterUrl": f"https://twitter.com/intent/tweet?text={share_text[:280]}",
        "linkedinUrl": f"https://www.linkedin.com/sharing/share-offsite/?url=https://cryptopulse.in/check/{results['domain']}"
    }
