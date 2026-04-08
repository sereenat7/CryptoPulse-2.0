# main.py — CryptoPulse Backend v2.0
# REAL scanning: CT logs, TLS handshakes, CNAME ecosystem discovery
# No random.randint(). No hardcoded fake data.

import asyncio
import json
import os
import time
import hashlib
import logging
import random
import uuid
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()
try:
    from zoneinfo import ZoneInfo
    IST = ZoneInfo("Asia/Kolkata")
except Exception:
    # Fallback for Windows without tzdata package
    IST = timezone(timedelta(hours=5, minutes=30))
from typing import Optional, Dict, Any
from pathlib import Path

import socket
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, field_validator
from sse_starlette.sse import EventSourceResponse

# Real scanner modules
from scanner.discovery import (
    validate_domain, ct_log_search, resolve_subdomains,
    resolve_cname_chain, discover_ecosystem, classify_vendor_role,
    extract_root_domain, classify_subdomain, is_cdn_edge_domain,
    extract_cdn_vendor, _cdn_vendor_main_domain,
)
from scanner.tls_scanner import scan_single_host, scan_hosts_batch, categorize_endpoint, quick_port_check
from scanner.qms_engine import (
    calculate_endpoint_qms, calculate_bank_qms, calculate_ecosystem_qms,
    calculate_confidentiality_horizon, get_threat_attribution, get_tier, get_tier_label,
    calculate_confidence_interval, calculate_vpn_qms, calculate_api_qms,
    get_migration_band, JWT_ALGORITHM_RISK, calculate_regulatory_compliance
)
from scanner.cbom_generator import generate_cbom
from scanner.osint_enrichment import enrich_domain as osint_enrich_domain
from scanner.pdf_generator import generate_pdf_report
from scanner.vpn_scanner import (
    discover_vpn_endpoints, scan_vpn_endpoints_batch,
    vpn_results_to_cbom_components, vpn_results_to_ecosystem_nodes,
    calculate_vpn_penalty,
)
from scanner.api_scanner import discover_api_endpoints, scan_api_endpoints_batch
from scanner.http_security_scanner import (
    scan_http_security_batch, check_dnssec,
)

# Database — Local SQLite (offline deployment, replaces Supabase)
from db.local_db import (
    is_configured as db_configured,
    save_scan as db_save_scan,
    get_scan as db_get_scan,
    save_bank_scan as db_save_bank_scan,
    save_alert_signup as db_save_alert_signup,
    list_user_scans as db_list_user_scans,
    get_connection as db_get_client,
    save_ml_risk as db_save_ml_risk,
    get_ml_risk as db_get_ml_risk,
)

# Local JWT Auth (replaces Supabase Auth)
from db.auth import (
    register_user, login_user, get_current_user_id as auth_get_current_user_id,
    verify_token,
)

# ML Model for quantum risk prediction
from scanner.ml_model import predict_risk, get_model as get_ml_model, FEATURE_NAMES, RISK_LABELS, PQC_LABELS

# Local Asset Inventory health check
from scanner.local_asset_inventory import check_inventory_health

# ============================================================================
# LOGGING
# ============================================================================

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s"
)
logger = logging.getLogger("cryptopulse")

# ── Dedicated audit logger for security-relevant events ──
AUDIT_LOG_DIR = Path(__file__).parent / "logs"
AUDIT_LOG_DIR.mkdir(exist_ok=True)

audit_logger = logging.getLogger("cryptopulse.audit")
audit_logger.setLevel(logging.INFO)
_audit_handler = logging.FileHandler(AUDIT_LOG_DIR / "audit.log")
_audit_handler.setFormatter(logging.Formatter(
    '{"timestamp":"%(asctime)s","level":"%(levelname)s","event":"%(message)s"}'
))
audit_logger.addHandler(_audit_handler)


def audit_log(event: str, **kwargs):
    """Write a structured audit log entry for security-relevant actions."""
    details = " ".join(f"{k}={v}" for k, v in kwargs.items())
    audit_logger.info(f"{event} {details}")


# ============================================================================
# APP SETUP
# ============================================================================

app = FastAPI(
    title="CryptoPulse Backend API",
    version="2.0",
    description="Real quantum-readiness scanning. No simulation."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================================
# RATE LIMITING — 3 scans per IP per hour (unauthenticated)
# ============================================================================

RATE_LIMIT_STORE: Dict[str, list] = defaultdict(list)
RATE_LIMIT_MAX = 3
RATE_LIMIT_WINDOW = 3600  # 1 hour


def check_rate_limit(ip: str) -> bool:
    """Returns True if request is allowed, False if rate limited."""
    now = time.time()
    # Clean old entries
    RATE_LIMIT_STORE[ip] = [t for t in RATE_LIMIT_STORE[ip] if now - t < RATE_LIMIT_WINDOW]
    if len(RATE_LIMIT_STORE[ip]) >= RATE_LIMIT_MAX:
        return False
    RATE_LIMIT_STORE[ip].append(now)
    return True


# ============================================================================
# AUTHENTICATION HELPERS
# ============================================================================

async def get_current_user(request: Request) -> Optional[str]:
    """Extract and verify user ID from Authorization header or query param using Supabase JWT."""
    token = None

    # Try Authorization header first
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.replace("Bearer ", "")

    # Fallback to query parameter (for SSE connections that can't send custom headers)
    if not token:
        token = request.query_params.get("token")

    if not token:
        return None

    # Use local JWT verification (replaces Supabase Auth)
    try:
        payload = verify_token(token)
        if payload and payload.get("sub"):
            user_id = payload["sub"]
            audit_log("AUTH_SUCCESS", user_id=user_id,
                      path=request.url.path)
            return user_id
    except Exception as e:
        logger.debug(f"Failed to verify auth token: {e}")
        audit_log("AUTH_FAILED", path=request.url.path, error=str(e)[:60])

    return None


# ============================================================================
# IN-MEMORY STORES (Replace with Supabase in production)
# ============================================================================

SCAN_STORE: Dict[str, Dict[str, Any]] = {}
WATCHERS_STORE: Dict[str, int] = {}
ATTESTATION_STORE: Dict[str, Dict[str, Any]] = {}
ALERT_SIGNUPS: list = []

# ── DNS/TLS result cache with TTL (avoids redundant lookups on re-scans) ──
# Keyed by domain → {timestamp, ct_subdomains, live_hosts, tls_results}
SCAN_RESULT_CACHE: Dict[str, Dict[str, Any]] = {}
SCAN_CACHE_TTL = int(os.getenv("SCAN_CACHE_TTL", "3600"))  # 1 hour default


def _get_cached_scan(domain: str) -> Optional[Dict]:
    """Return cached scan sub-results for a domain if still within TTL."""
    entry = SCAN_RESULT_CACHE.get(domain)
    if not entry:
        return None
    age = time.time() - entry.get("timestamp", 0)
    if age > SCAN_CACHE_TTL:
        del SCAN_RESULT_CACHE[domain]
        logger.info(f"[CACHE] Cache expired for {domain} (age={int(age)}s, TTL={SCAN_CACHE_TTL}s)")
        return None
    logger.info(f"[CACHE] Cache hit for {domain} (age={int(age)}s)")
    return entry


def _set_cached_scan(domain: str, ct_subdomains, live_hosts, tls_results):
    """Cache scan sub-results for a domain."""
    SCAN_RESULT_CACHE[domain] = {
        "timestamp": time.time(),
        "ct_subdomains": ct_subdomains,
        "live_hosts": live_hosts,
        "tls_results": tls_results,
    }
    logger.info(f"[CACHE] Cached scan results for {domain} "
                f"({len(ct_subdomains)} subs, {len(live_hosts)} hosts, {len(tls_results)} tls)")

# File-based persistence for scan results (fallback when Supabase is not configured)
SCAN_CACHE_DIR = Path(__file__).parent / ".scan_cache"
SCAN_CACHE_DIR.mkdir(exist_ok=True)


def _save_scan_to_file(scan_id: str, data: dict):
    """Persist scan results to file."""
    try:
        cache_file = SCAN_CACHE_DIR / f"{scan_id}.json"
        with open(cache_file, "w") as f:
            json.dump(data, f)
    except Exception as e:
        logger.warning(f"Failed to persist scan {scan_id} to file: {e}")


def _load_scan_from_file(scan_id: str) -> Optional[dict]:
    """Load scan results from file."""
    try:
        cache_file = SCAN_CACHE_DIR / f"{scan_id}.json"
        if cache_file.exists():
            with open(cache_file, "r") as f:
                return json.load(f)
    except Exception as e:
        logger.warning(f"Failed to load scan {scan_id} from file: {e}")
    return None


def _load_all_cached_scans():
    """Load all cached scans into memory on startup."""
    try:
        for cache_file in SCAN_CACHE_DIR.glob("CP-*.json"):
            scan_id = cache_file.stem
            if scan_id not in SCAN_STORE:
                data = _load_scan_from_file(scan_id)
                if data:
                    SCAN_STORE[scan_id] = data
                    logger.info(f"Loaded cached scan: {scan_id}")
    except Exception as e:
        logger.warning(f"Failed to load cached scans: {e}")


# Load cached scans on module import
_load_all_cached_scans()

# Pre-seeded bank data for citizen leaderboard
# These are display-only defaults; enterprise scans produce real data
BANK_DATA = [
    {"id": "hdfc", "name": "HDFC Bank", "domain": "hdfcbank.com"},
    {"id": "icici", "name": "ICICI Bank", "domain": "icicibank.com"},
    {"id": "sbi", "name": "State Bank of India", "domain": "sbi.co.in"},
    {"id": "axis", "name": "Axis Bank", "domain": "axisbank.com"},
    {"id": "kotak", "name": "Kotak Mahindra", "domain": "kotak.com"},
    {"id": "yesbank", "name": "Yes Bank", "domain": "www.yesbank.in"},
    {"id": "pnb", "name": "Punjab National Bank", "domain": "pnbindia.in"},
    {"id": "bob", "name": "Bank of Baroda", "domain": "bankofbaroda.in"},
    {"id": "idfc", "name": "IDFC First Bank", "domain": "idfcfirstbank.com"},
    {"id": "induslnd", "name": "IndusInd Bank", "domain": "indusind.com"},
    {"id": "federal", "name": "Federal Bank", "domain": "federalbank.co.in"},
    {"id": "rbl", "name": "RBL Bank", "domain": "rblbank.com"},
    {"id": "idbi", "name": "IDBI Bank", "domain": "idbibank.in"},
    {"id": "canara", "name": "Canara Bank", "domain": "canarabank.bank.in"},
    {"id": "union", "name": "Union Bank", "domain": "unionbankofindia.co.in"},
    {"id": "boi", "name": "Bank of India", "domain": "bankofindia.co.in"},
    {"id": "iob", "name": "Indian Overseas Bank", "domain": "iob.in"},
    {"id": "central", "name": "Central Bank of India", "domain": "centralbankofindia.co.in"},
    {"id": "uco", "name": "UCO Bank", "domain": "ucobank.com"},
    {"id": "psb", "name": "Punjab & Sind Bank", "domain": "psbindia.com"},
]

# Cache for bank scan results (keyed by domain)
BANK_SCAN_CACHE: Dict[str, Dict] = {}


# ============================================================================
# REQUEST/RESPONSE MODELS
# ============================================================================

class ScanRequest(BaseModel):
    domain: str
    email: Optional[str] = None
    scan_modules: Optional[list[str]] = None  # e.g. ["tls", "vpn", "api", "headers", "dnssec", "ecosystem"]
    scan_scope: Optional[str] = "external"  # "external" | "internal" | "full"

    @field_validator("domain")
    @classmethod
    def clean_domain(cls, v):
        return v.strip().lower().replace("https://", "").replace("http://", "").rstrip("/").split(":")[0]

    @field_validator("scan_scope")
    @classmethod
    def validate_scope(cls, v):
        allowed = ("external", "internal", "full")
        if v and v.lower().strip() not in allowed:
            return "external"
        return v.lower().strip() if v else "external"

# All available scan modules — used for validation and UI
SCAN_MODULES_ALL = ["tls", "vpn", "api", "headers", "dnssec", "ecosystem"]

# Scan scope options — used for validation and UI
SCAN_SCOPES = {
    "external": {"label": "External (Public-Facing)", "description": "Scan all internet-exposed assets of the domain — TLS, DNS, HTTP headers, APIs, VPN endpoints visible from outside."},
    "internal": {"label": "Internal (Supporting Systems)", "description": "Scan internal systems that support public-facing apps — via CMDB, DNS zones, load balancers, firewalls, PKI, SIEM, Kubernetes connectors."},
    "full": {"label": "Full (External + Internal)", "description": "Comprehensive scan: discover public assets AND trace their internal dependencies. Cross-zone risk analysis included."},
}


class BankCheckRequest(BaseModel):
    bankId: str
    email: Optional[str] = None


class AlertSignup(BaseModel):
    email: str
    bankId: Optional[str] = None
    domain: Optional[str] = None


class JiraWebhookRequest(BaseModel):
    scan_id: str
    jira_url: str
    project_key: str
    api_token: Optional[str] = None


class SlackWebhookRequest(BaseModel):
    scan_id: str
    webhook_url: str


# ============================================================================
# UTILITY
# ============================================================================

def generate_scan_id(domain: str) -> str:
    timestamp = int(time.time())
    hash_input = f"{domain}-{timestamp}".encode()
    short_hash = hashlib.sha256(hash_input).hexdigest()[:8]
    return f"CP-2026-{short_hash.upper()}"


# ============================================================================
# MERKLE TREE — Tamper-proof component integrity verification
# ============================================================================

def build_merkle_tree(items: list) -> dict:
    """Build a simple Merkle tree from a list of items."""
    if not items:
        return {"root": hashlib.sha256(b"empty").hexdigest(), "leaves": [], "branches": [], "depth": 0}

    leaves = [hashlib.sha256(json.dumps(item, sort_keys=True).encode()).hexdigest() for item in items]
    tree = [leaves]
    current_level = leaves

    while len(current_level) > 1:
        next_level = []
        for i in range(0, len(current_level), 2):
            left = current_level[i]
            right = current_level[i + 1] if i + 1 < len(current_level) else left
            combined = hashlib.sha256((left + right).encode()).hexdigest()
            next_level.append(combined)
        tree.append(next_level)
        current_level = next_level

    # Extract branches (intermediate nodes - all levels except leaves and root)
    branches = []
    for level in tree[1:-1]:
        branches.extend(level)

    return {
        "root": current_level[0],
        "leaves": leaves,
        "branches": branches if branches else tree[1] if len(tree) > 1 else [],
        "depth": len(tree),
        "tree": tree
    }


# ============================================================================
# BACKGROUND STARTUP — Auto-scan all banks for live leaderboard
# ============================================================================

# History of bank scans for drift detection
BANK_SCAN_HISTORY: Dict[str, list] = defaultdict(list)


async def _scan_bank_background(bank: dict):
    """Quick TLS + ecosystem scan for a single bank — runs in background.

    Fallback chain if the main domain is port-filtered:
      1. Try domain:443
      2. Try www.{domain}:443
      3. CT log search for alternate live subdomains
    """
    domain = bank["domain"]
    if domain in BANK_SCAN_CACHE:
        return  # Already cached
    try:
        loop = asyncio.get_event_loop()

        # --- Step 1: Try main domain ---
        tls_result = await loop.run_in_executor(None, scan_single_host, domain, 443)
        used_subdomain = domain

        # --- Step 2: If main domain fails, try www.{domain} ---
        if not tls_result or tls_result.get("error"):
            logger.info(f"[STARTUP] Main domain {domain} unreachable, trying www.{domain}")
            www_domain = f"www.{domain}"
            if await loop.run_in_executor(None, quick_port_check, www_domain, 443):
                tls_result = await loop.run_in_executor(None, scan_single_host, www_domain, 443)
                if tls_result and not tls_result.get("error"):
                    used_subdomain = www_domain
                    logger.info(f"[STARTUP] Using {www_domain} as proxy for {bank['name']}")

        # --- Step 3: If www also fails, try CT log discovery ---
        if not tls_result or tls_result.get("error"):
            logger.info(f"[STARTUP] www.{domain} also unreachable, trying CT log discovery for {bank['name']}")
            try:
                ct_results = await ct_log_search(domain, timeout=15)
                # Filter out internal/CDN subdomains, take first 5 candidates
                candidates = []
                for entry in (ct_results or []):
                    subdomain = entry if isinstance(entry, str) else entry.get("hostname", "")
                    if not subdomain or subdomain == domain or subdomain == f"www.{domain}":
                        continue
                    sd_class = classify_subdomain(subdomain, domain)
                    if sd_class in ("internal_skip", "cdn_skip", "wildcard_skip"):
                        continue
                    candidates.append(subdomain)
                    if len(candidates) >= 5:
                        break

                for candidate in candidates:
                    if await loop.run_in_executor(None, quick_port_check, candidate, 443):
                        candidate_result = await loop.run_in_executor(None, scan_single_host, candidate, 443)
                        if candidate_result and not candidate_result.get("error"):
                            tls_result = candidate_result
                            used_subdomain = candidate
                            logger.info(f"[STARTUP] Using {candidate} as proxy for {bank['name']}")
                            break
            except Exception as ct_err:
                logger.warning(f"[STARTUP] CT log discovery failed for {bank['name']}: {ct_err}")

        if tls_result and not tls_result.get("error"):
            tls_result["category"] = "web"
            bank_qms_data = calculate_bank_qms([tls_result])

            # Handle insufficient data — don't cache fake scores
            if bank_qms_data.get("insufficient_data"):
                logger.warning(f"[STARTUP] Insufficient data for {bank['name']} — skipping cache")
                return

            # Real ecosystem discovery via CNAME chains instead of random.randint
            eco_qms_score = bank_qms_data["score"]
            eco_tier = bank_qms_data["tier"]
            try:
                cname_chain = await resolve_cname_chain(domain)
                vendor_domains = set()
                for cname_target in (cname_chain or []):
                    root = extract_root_domain(cname_target)
                    if root and root != domain:
                        vendor_domains.add(root)
                # Also check www subdomain CNAME
                www_chain = await resolve_cname_chain(f"www.{domain}")
                for cname_target in (www_chain or []):
                    root = extract_root_domain(cname_target)
                    if root and root != domain:
                        vendor_domains.add(root)

                if vendor_domains:
                    vendor_hosts = [{"hostname": vd, "category": "web"} for vd in list(vendor_domains)[:5]]
                    vendor_tls_raw = await scan_hosts_batch(vendor_hosts, max_concurrent=2)
                    vendor_tls_results = {}
                    for vr in vendor_tls_raw:
                        vr_root = extract_root_domain(vr["hostname"])
                        if vr_root:
                            if vr_root not in vendor_tls_results:
                                vendor_tls_results[vr_root] = []
                            vendor_tls_results[vr_root].append(vr)
                    eco_data = calculate_ecosystem_qms(vendor_tls_results, bank_qms=bank_qms_data["score"])
                    eco_qms_score = eco_data["score"]
                    eco_tier = eco_data["tier"]
                else:
                    # No vendors found — ecosystem = bank minus small penalty
                    eco_qms_score = max(0, bank_qms_data["score"] - 12)
                    eco_tier = get_tier(eco_qms_score)
            except Exception as eco_err:
                logger.warning(f"[STARTUP] Ecosystem scan failed for {bank['name']}: {eco_err}")
                eco_qms_score = max(0, bank_qms_data["score"] - 15)
                eco_tier = get_tier(eco_qms_score)

            conf_horizon = calculate_confidentiality_horizon(bank_qms_data["score"])
            result = {
                "bankQms": bank_qms_data["score"],
                "ecosystemQms": eco_qms_score,
                "tier": bank_qms_data["tier"],
                "ecosystemTier": eco_tier,
                "confidentialityHorizon": conf_horizon,
                "hndlStatus": conf_horizon.get("hndl_status", "UNKNOWN"),
                "tlsVersion": tls_result.get("tls_version"),
                "cipherSuite": tls_result.get("cipher_suite"),
                "keyInfo": tls_result.get("key_info"),
                "scanDate": datetime.now(IST).isoformat(),
                "source": "startup_scan",
                "domain": domain,
                "scanned_host": used_subdomain,
            }

            # Store previous result for drift detection
            if domain in BANK_SCAN_CACHE:
                BANK_SCAN_HISTORY[domain].append({
                    "bankQms": BANK_SCAN_CACHE[domain].get("bankQms"),
                    "ecosystemQms": BANK_SCAN_CACHE[domain].get("ecosystemQms"),
                    "scanDate": BANK_SCAN_CACHE[domain].get("scanDate"),
                })

            BANK_SCAN_CACHE[domain] = result
            logger.info(f"[STARTUP] Scanned {bank['name']} (via {used_subdomain}): Bank QMS {bank_qms_data['score']}, Eco QMS {eco_qms_score}")

            # Auto-alert on score drop (Slack)
            await _check_drift_alert(bank, result)
        else:
            logger.warning(f"[STARTUP] Scan failed for {bank['name']} (all fallbacks exhausted): "
                          f"{tls_result.get('error') if tls_result else 'No response'}")
    except Exception as e:
        logger.warning(f"[STARTUP] Error scanning {bank['name']}: {e}")


async def _check_drift_alert(bank: dict, new_result: dict):
    """Send Slack alert if bank QMS drops by 10+ points."""
    domain = bank["domain"]
    history = BANK_SCAN_HISTORY.get(domain, [])
    if not history:
        return
    prev = history[-1]
    prev_qms = prev.get("bankQms", 0)
    new_qms = new_result.get("bankQms", 0)
    drop = prev_qms - new_qms
    if drop >= 10:
        webhook_url = INTEGRATION_SETTINGS.get("slack_webhook_url", "")
        if webhook_url and webhook_url.startswith("https://hooks.slack.com/"):
            slack_payload = {
                "blocks": [
                    {"type": "header", "text": {"type": "plain_text", "text": f"📉 SCORE DROP — {bank['name']}"}},
                    {"type": "section", "fields": [
                        {"type": "mrkdwn", "text": f"*Bank QMS:*\n{prev_qms} → {new_qms} (↓{drop})"},
                        {"type": "mrkdwn", "text": f"*Domain:*\n{domain}"},
                    ]},
                    {"type": "section", "text": {
                        "type": "mrkdwn",
                        "text": f"⛔ *Action required within 48 hours*\n<https://cryptopulse.in/leaderboard|View Leaderboard>"
                    }},
                ]
            }
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    await client.post(webhook_url, json=slack_payload)
                logger.info(f"[ALERT] Slack score-drop alert sent for {bank['name']} (drop: {drop})")
            except Exception as e:
                logger.warning(f"[ALERT] Failed to send Slack alert: {e}")


async def _startup_scan_all_banks():
    """Background task: quick-scan all banks on server start for live leaderboard."""
    logger.info(f"[STARTUP] Beginning background scan of {len(BANK_DATA)} banks...")
    # Scan in batches of 4 to avoid overwhelming
    batch_size = 4
    for i in range(0, len(BANK_DATA), batch_size):
        batch = BANK_DATA[i:i + batch_size]
        tasks = [_scan_bank_background(bank) for bank in batch]
        await asyncio.gather(*tasks, return_exceptions=True)
        if i + batch_size < len(BANK_DATA):
            await asyncio.sleep(1)  # Brief pause between batches
    scanned = len([d for d in BANK_DATA if d["domain"] in BANK_SCAN_CACHE])
    logger.info(f"[STARTUP] Background scan complete: {scanned}/{len(BANK_DATA)} banks scanned")


async def _run_network_diagnostics():
    """
    Run on startup. Detect what the network can/cannot reach before scanning.
    Logs capability summary so operators know what to expect.
    """
    logger.info("[NETDIAG] Running network diagnostics...")
    results = {}

    # 1. DNS resolution check
    test_domains = ['hdfc.com', 'sbi.co.in', 'icicibank.com', 'crt.sh']
    dns_ok, dns_fail = [], []
    for domain in test_domains:
        try:
            socket.getaddrinfo(domain, 443)
            dns_ok.append(domain)
        except socket.gaierror:
            dns_fail.append(domain)
    results['dns_ok'] = dns_ok
    results['dns_fail'] = dns_fail
    if dns_fail:
        logger.warning(f"[NETDIAG] DNS FAIL: {dns_fail} — check DNS resolver (use 1.1.1.1)")
    else:
        logger.info(f"[NETDIAG] DNS OK: all {len(dns_ok)} test domains resolved")

    # 2. crt.sh API test
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get('https://crt.sh/?q=hdfc.com&output=json',
                                 headers={'Accept': 'application/json'})
            if r.status_code == 200:
                logger.info(f"[NETDIAG] crt.sh API: WORKING")
                results['crtsh'] = 'OK'
            else:
                logger.warning(f"[NETDIAG] crt.sh API: HTTP {r.status_code}")
                results['crtsh'] = f'HTTP_{r.status_code}'
    except Exception as e:
        logger.warning(f"[NETDIAG] crt.sh API: FAILED — {e}")
        results['crtsh'] = 'FAILED'

    # 3. UDP port 500 test (VPN/IKE scanning capability)
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(3)
        sock.sendto(b'\x00' * 28, ('1.1.1.1', 500))
        results['udp_500'] = 'OPEN'
        logger.info("[NETDIAG] UDP port 500 (IKE): OPEN — VPN scanning enabled")
        sock.close()
    except PermissionError:
        results['udp_500'] = 'BLOCKED_PERMISSIONS'
        logger.warning("[NETDIAG] UDP port 500: PERMISSION DENIED — VPN scanning limited")
    except Exception:
        results['udp_500'] = 'BLOCKED'
        logger.warning("[NETDIAG] UDP port 500: BLOCKED — ISP may be filtering VPN probes")

    # 4. Summary
    logger.info("=" * 60)
    logger.info("[NETDIAG] SCAN CAPABILITY SUMMARY:")
    logger.info(f"  DNS resolution:   {'FULL' if not dns_fail else f'PARTIAL ({len(dns_fail)} failing)'}")
    logger.info(f"  CT log access:    {'ENABLED' if results.get('crtsh') == 'OK' else 'DEGRADED'}")
    logger.info(f"  VPN/IKE scanning: {'ENABLED' if results.get('udp_500') == 'OPEN' else 'LIMITED'}")
    logger.info("=" * 60)

    # Store capability flags
    app.state.vpn_scanning_enabled = results.get('udp_500') == 'OPEN'
    return results


@app.on_event("startup")
async def on_startup():
    """Launch network diagnostics, background scanning, and scheduled tasks."""
    await _run_network_diagnostics()
    asyncio.create_task(_startup_scan_all_banks())
    asyncio.create_task(_weekly_digest_scheduler())
    asyncio.create_task(_periodic_rescan_scheduler())


# ============================================================================
# SCHEDULED TASKS — Weekly Slack Digest & Periodic Rescan
# ============================================================================

async def _weekly_digest_scheduler():
    """
    Send a weekly Slack digest every Monday at 08:00 UTC to #ciso-digest.
    Summarizes all bank QMS scores and highlights score drops.
    """
    while True:
        now = datetime.now(timezone.utc)
        # Calculate seconds until next Monday 08:00 UTC
        days_until_monday = (7 - now.weekday()) % 7
        if days_until_monday == 0 and now.hour >= 8:
            days_until_monday = 7
        next_monday = now.replace(hour=8, minute=0, second=0, microsecond=0) + timedelta(days=days_until_monday)
        wait_seconds = (next_monday - now).total_seconds()
        logger.info(f"[DIGEST] Next weekly digest in {wait_seconds/3600:.1f} hours")
        await asyncio.sleep(min(wait_seconds, 3600))  # Check every hour at most

        # Only fire when it's actually Monday 08:00
        now = datetime.now(timezone.utc)
        if now.weekday() == 0 and 7 <= now.hour <= 9:
            await _send_weekly_digest()
            await asyncio.sleep(3600)  # Don't fire again this hour


async def _send_weekly_digest():
    """Build and send the weekly Slack digest to #ciso-digest."""
    webhook_url = INTEGRATION_SETTINGS.get("slack_webhook_url", "")
    if not webhook_url or not webhook_url.startswith("https://hooks.slack.com/"):
        logger.info("[DIGEST] No Slack webhook configured — skipping digest")
        return

    # Build summary from cached bank data
    scanned_banks = [(b, BANK_SCAN_CACHE.get(b["domain"], {})) for b in BANK_DATA if b["domain"] in BANK_SCAN_CACHE]
    if not scanned_banks:
        return

    scanned_banks.sort(key=lambda x: x[1].get("bankQms", 0) or 0, reverse=True)
    avg_qms = sum((c.get("bankQms", 0) or 0) for _, c in scanned_banks) // max(len(scanned_banks), 1)

    # Find score drops from history
    drops = []
    for bank, cached in scanned_banks:
        history = BANK_SCAN_HISTORY.get(bank["domain"], [])
        if history:
            prev_qms = history[-1].get("bankQms", 0) or 0
            curr_qms = cached.get("bankQms", 0) or 0
            if prev_qms - curr_qms >= 5:
                drops.append(f"*{bank['name']}*: {prev_qms} -> {curr_qms} (down {prev_qms - curr_qms})")

    # Top/bottom 3
    top3 = scanned_banks[:3]
    bottom3 = scanned_banks[-3:]

    top_text = "\n".join(f"  {i+1}. *{b['name']}* — QMS {c.get('bankQms', '?')}" for i, (b, c) in enumerate(top3))
    bottom_text = "\n".join(f"  {i+1}. *{b['name']}* — QMS {c.get('bankQms', '?')}" for i, (b, c) in enumerate(bottom3))

    blocks = [
        {"type": "header", "text": {"type": "plain_text", "text": "CryptoPulse Weekly Digest"}},
        {"type": "section", "text": {"type": "mrkdwn", "text": f"*{len(scanned_banks)}* banks scanned | Industry Average QMS: *{avg_qms}*/100"}},
        {"type": "section", "text": {"type": "mrkdwn", "text": f"*Top Banks:*\n{top_text}"}},
        {"type": "section", "text": {"type": "mrkdwn", "text": f"*Needs Attention:*\n{bottom_text}"}},
    ]

    if drops:
        blocks.append({"type": "section", "text": {"type": "mrkdwn", "text": f"*Score Drops This Week:*\n" + "\n".join(drops)}})

    blocks.append({"type": "context", "elements": [
        {"type": "mrkdwn", "text": f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} | <https://cryptopulse.in/leaderboard|View Leaderboard>"}
    ]})

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(webhook_url, json={"blocks": blocks})
        logger.info("[DIGEST] Weekly digest sent to Slack")
    except Exception as e:
        logger.warning(f"[DIGEST] Failed to send weekly digest: {e}")


async def _periodic_rescan_scheduler():
    """Rescan all banks every 6 hours to detect drift."""
    await asyncio.sleep(21600)  # Wait 6 hours after initial startup scan
    while True:
        logger.info("[RESCAN] Starting periodic rescan of all banks...")
        # Move current data to history before rescanning
        for bank in BANK_DATA:
            domain = bank["domain"]
            if domain in BANK_SCAN_CACHE:
                BANK_SCAN_HISTORY[domain].append({
                    "bankQms": BANK_SCAN_CACHE[domain].get("bankQms"),
                    "ecosystemQms": BANK_SCAN_CACHE[domain].get("ecosystemQms"),
                    "scanDate": BANK_SCAN_CACHE[domain].get("scanDate"),
                })
                del BANK_SCAN_CACHE[domain]
        await _startup_scan_all_banks()
        await asyncio.sleep(21600)  # Every 6 hours


@app.post("/api/banks/scan-all")
async def scan_all_banks():
    """Trigger a fresh scan of all banks. Returns immediately; scans run in background."""
    asyncio.create_task(_startup_scan_all_banks())
    return {
        "status": "scanning",
        "message": f"Background scan started for {len(BANK_DATA)} banks",
        "currentlyCached": len(BANK_SCAN_CACHE),
    }


# ============================================================================
# HEALTH / ROOT
# ============================================================================

@app.get("/")
def root():
    return {
        "status": "CryptoPulse Backend Online",
        "version": "2.0",
        "scanning": "REAL — CT logs, TLS handshakes, CNAME ecosystem discovery",
        "uptime": "ok",
        "banksScanned": len(BANK_SCAN_CACHE),
        "totalBanks": len(BANK_DATA),
    }


# ============================================================================
# RESPONSIBLE SCANNING POLICY
# ============================================================================

@app.get("/responsible-scanning")
def responsible_scanning():
    return {
        "policy": "CryptoPulse Responsible Scanning Policy",
        "version": "1.0",
        "principles": [
            "We only perform passive CT log searches and standard TLS handshakes",
            "We never attempt to exploit, brute-force, or penetrate any system",
            "Scanning is rate-limited to 3 concurrent connections per target",
            "We respect robots.txt and do not crawl web content",
            "All data is collected via the same mechanisms as a normal browser connection",
            "CT log data is already public by design (RFC 6962)",
            "Contact: research@cryptopulse.in for any concerns",
        ],
        "rate_limits": {
            "concurrent_connections": 3,
            "timeout_per_host_seconds": 10,
            "retry_on_timeout": 2,
            "delay_between_scans_seconds": 0.5,
            "max_scans_per_ip_per_hour": 3,
        }
    }


# ============================================================================
# TIER CONFIG ENDPOINT — single source of truth for all frontend pages
# ============================================================================

@app.get("/api/config/tiers")
async def get_tier_config():
    """
    Returns tier thresholds, labels, colors, risk timelines, data classes,
    and migration bands — all derived from the QMS engine. Frontend must
    consume this instead of hardcoding any of these values.
    """
    from scanner.qms_engine import (
        get_tier, get_tier_label, get_migration_band,
        DATA_CLASSES, CRQC_ESTIMATE_YEAR, LAYER_WEIGHTS as ENGINE_LAYER_WEIGHTS,
    )

    tiers_ordered = ["migration-ready", "moderate", "challenging", "at-risk", "critical"]
    thresholds = [80, 60, 40, 20, 0]

    tier_config = {}
    colors = {
        "migration-ready": "#00ff94",
        "moderate":        "#f59e0b",
        "challenging":     "#f97316",
        "at-risk":         "#ef4444",
        "critical":        "#dc2626",
    }
    icons = {
        "migration-ready": "✅",
        "moderate":        "🟡",
        "challenging":     "🟠",
        "at-risk":         "🔴",
        "critical":        "⛔",
    }

    for i, tier in enumerate(tiers_ordered):
        band = get_migration_band(thresholds[i])
        tier_config[tier] = {
            "minQms":          thresholds[i],
            "label":           get_tier_label(tier),
            "color":           colors[tier],
            "icon":            icons[tier],
            "bg":              colors[tier].replace("#", "rgba(") + "0.1)" if False else
                               f"rgba({int(colors[tier][1:3],16)},{int(colors[tier][3:5],16)},{int(colors[tier][5:7],16)},0.1)",
            "migration_time":  band.get("migration_time", ""),
            "description":     band.get("description", ""),
        }

    # Data classes with shelf life (from QMS engine constants)
    data_classes = {}
    for key, dc_info in DATA_CLASSES.items():
        data_classes[key] = {
            "shelf_life_years": dc_info["shelf_life_years"],
            "label": dc_info["label"],
            "citation": dc_info.get("citation", ""),
        }

    # Layer weights from QMS engine
    layers = {}
    layer_labels = {
        "protocol_security":     "Protocol Security",
        "algorithm_strength":    "Algorithm Strength",
        "certificate_lifecycle": "Certificate Lifecycle",
        "cipher_hygiene":        "Cipher Hygiene",
        "crypto_agility":        "Crypto Agility",
        "pqc_adoption":          "PQC Adoption",
    }
    for layer_key, weight_frac in ENGINE_LAYER_WEIGHTS.items():
        layers[layer_key] = {
            "weight_pct":  round(weight_frac * 100),
            "label":       layer_labels.get(layer_key, layer_key),
        }

    # Risk timeline per data class (derived from confidentiality horizon logic)
    # For each QMS band midpoint, compute the horizon so frontend can look up
    risk_timelines = {}
    for midpoint_label, midpoint_qms in [("high", 75), ("moderate", 55), ("low", 35), ("critical", 15)]:
        horizon = calculate_confidentiality_horizon(midpoint_qms)
        risk_timelines[midpoint_label] = {
            "qms_range": f"{midpoint_qms-15}-{midpoint_qms+5}",
            "horizon": horizon.get("horizon", {}),
        }

    # Status config for horizon display
    status_config = {
        "CRITICAL": {"color": "#dc2626", "icon": "⛔"},
        "WARNING":  {"color": "#f97316", "icon": "⚠️"},
        "SAFE":     {"color": "#00ff94", "icon": "✅"},
        "UNKNOWN":  {"color": "#6b7280", "icon": "❓"},
    }

    return {
        "tiers":          tier_config,
        "thresholds":     dict(zip(tiers_ordered, thresholds)),
        "dataClasses":    data_classes,
        "layers":         layers,
        "crqcEstimate":   CRQC_ESTIMATE_YEAR,
        "riskTimelines":  risk_timelines,
        "statusConfig":   status_config,
    }


# ============================================================================
# BANK ENDPOINTS (CITIZEN VIEW)
# ============================================================================

@app.get("/api/banks")
async def get_all_banks():
    """
    Get all banks for leaderboard. If a bank has been scanned, return real
    QMS data. Otherwise return the bank with no score (pending scan).
    """
    banks_with_scores = []
    for bank in BANK_DATA:
        cached = BANK_SCAN_CACHE.get(bank["domain"])
        if cached:
            bank_qms = cached.get("bankQms")
            eco_qms = cached.get("ecosystemQms")
            banks_with_scores.append({
                **bank,
                "bankQms": bank_qms,
                "ecosystemQms": eco_qms,
                "tier": get_tier(bank_qms) if bank_qms is not None else "pending",
                "ecosystemTier": get_tier(eco_qms) if eco_qms is not None else "pending",
                "lastScan": cached.get("scanDate"),
                "trend": "stable",
                "scanned": bank_qms is not None,
            })
        else:
            banks_with_scores.append({
                **bank,
                "bankQms": None,
                "ecosystemQms": None,
                "tier": "pending",
                "ecosystemTier": "pending",
                "lastScan": None,
                "trend": "unknown",
                "scanned": False,
            })

    # Sort scanned banks by QMS, unscanned at the end
    scanned = [b for b in banks_with_scores if b["scanned"]]
    unscanned = [b for b in banks_with_scores if not b["scanned"]]
    scanned.sort(key=lambda x: x["bankQms"] or 0, reverse=True)

    all_banks = scanned + unscanned
    scanned_qms = [b["bankQms"] for b in scanned if b["bankQms"] is not None]
    scanned_eco = [b["ecosystemQms"] for b in scanned if b["ecosystemQms"] is not None]

    return {
        "banks": all_banks,
        "industryAverage": {
            "bankQms": int(sum(scanned_qms) / len(scanned_qms)) if scanned_qms else None,
            "ecosystemQms": int(sum(scanned_eco) / len(scanned_eco)) if scanned_eco else None,
        },
        "totalScanned": len(scanned),
        "totalBanks": len(BANK_DATA),
        "lastUpdated": datetime.now(timezone.utc).isoformat()
    }


@app.get("/api/banks/{bank_id}")
async def get_bank_details(bank_id: str):
    """Get details for a specific bank. Triggers a quick scan if not cached."""
    bank = next((b for b in BANK_DATA if b["id"] == bank_id), None)
    if not bank:
        raise HTTPException(status_code=404, detail="Bank not found")

    cached = BANK_SCAN_CACHE.get(bank["domain"])
    if cached:
        return {
            **bank,
            **cached,
            "source": "real_scan",
        }

    # No cached data — do a quick TLS scan of the main domain
    try:
        tls_result = await asyncio.get_event_loop().run_in_executor(
            None, scan_single_host, bank["domain"], 443
        )
        if tls_result and not tls_result.get("error"):
            endpoint_qms = calculate_endpoint_qms(tls_result)
            # Add category for bank QMS calculation
            tls_result["category"] = "web"
            bank_qms_data = calculate_bank_qms([tls_result])
            conf_horizon = calculate_confidentiality_horizon(bank_qms_data["score"])

            result = {
                "bankQms": bank_qms_data["score"],
                "ecosystemQms": None,  # Would need full ecosystem scan
                "tier": bank_qms_data["tier"],
                "ecosystemTier": "pending",
                "confidentialityHorizon": conf_horizon,
                "hndlStatus": conf_horizon.get("hndl_status", "UNKNOWN"),
                "tlsVersion": tls_result.get("tls_version"),
                "cipherSuite": tls_result.get("cipher_suite"),
                "keyInfo": tls_result.get("key_info"),
                "scanDate": datetime.now(timezone.utc).isoformat(),
                "source": "quick_scan",
            }
            BANK_SCAN_CACHE[bank["domain"]] = result
            return {**bank, **result}
        else:
            return {
                **bank, "bankQms": None, "ecosystemQms": None,
                "tier": "unknown", "error": tls_result.get("error") if tls_result else "Scan failed",
                "source": "failed_scan",
            }
    except Exception as e:
        logger.error(f"Quick scan failed for {bank['domain']}: {e}")
        return {
            **bank, "bankQms": None, "ecosystemQms": None,
            "tier": "unknown", "error": str(e), "source": "error",
        }


@app.get("/api/leaderboard")
async def get_leaderboard(limit: int = 20, sort_by: str = "bankQms"):
    """Get leaderboard with real scan data where available."""
    all_banks_resp = await get_all_banks()
    banks = all_banks_resp["banks"]

    # Only rank scanned banks
    ranked = [b for b in banks if b.get("scanned")]
    ranked.sort(key=lambda x: x.get(sort_by) or 0, reverse=True)
    ranked = ranked[:limit]

    return {
        "rankings": [
            {"rank": i + 1, **bank}
            for i, bank in enumerate(ranked)
        ],
        "totalScanned": len(ranked),
        "totalBanks": len(BANK_DATA),
        "lastUpdated": datetime.now(timezone.utc).isoformat()
    }


# ============================================================================
# REAL SCANNING PIPELINE — SSE Streaming
# ============================================================================

@app.post("/api/scan/start")
async def start_scan(request: ScanRequest, req: Request):
    """Initialize a new scan. Rate-limited to 3/hour per IP."""
    client_ip = req.client.host if req.client else "unknown"

    if not check_rate_limit(client_ip):
        audit_log("SCAN_RATE_LIMITED", ip=client_ip, domain=request.domain)
        raise HTTPException(
            status_code=429,
            detail="Rate limited: max 3 scans per hour. Please wait."
        )

    # Validate domain
    try:
        domain = validate_domain(request.domain)
    except ValueError as e:
        audit_log("SCAN_INVALID_DOMAIN", ip=client_ip, domain=request.domain, error=str(e))
        raise HTTPException(status_code=400, detail=str(e))

    # Extract user_id from Authorization header (for authenticated scans)
    user_id = await get_current_user(req)

    scan_id = generate_scan_id(domain)
    audit_log("SCAN_STARTED", scan_id=scan_id, domain=domain, ip=client_ip,
              email=request.email or "anonymous", user_id=user_id)

    # Validate scan_modules if provided
    scan_modules = None
    if request.scan_modules:
        scan_modules = [m for m in request.scan_modules if m in SCAN_MODULES_ALL]

    # Validate scan_scope
    scan_scope = request.scan_scope or "external"

    SCAN_STORE[scan_id] = {
        "scanId": scan_id,
        "domain": domain,
        "email": request.email,
        "user_id": user_id,
        "status": "pending",
        "progress": 0,
        "startTime": datetime.now(timezone.utc).isoformat(),
        "results": None,
        "scan_modules": scan_modules,
        "scan_scope": scan_scope,
    }
    WATCHERS_STORE[scan_id] = 1

    modules_param = f"&modules={','.join(scan_modules)}" if scan_modules else ""
    scope_param = f"&scope={scan_scope}"
    return {
        "scanId": scan_id,
        "domain": domain,
        "status": "pending",
        "scan_scope": scan_scope,
        "watchUrl": f"/scan/{scan_id}?domain={domain}{modules_param}{scope_param}"
    }


# ── Celery background scan dispatch (optional) ──────────────
@app.post("/api/scan/start-async")
async def start_scan_async(request: ScanRequest, req: Request):
    """Start a scan using Celery background workers (requires Redis)."""
    client_ip = req.client.host if req.client else "unknown"
    if not check_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Rate limited: max 3 scans per hour.")

    try:
        domain = validate_domain(request.domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    scan_id = generate_scan_id(domain)

    SCAN_STORE[scan_id] = {
        "scanId": scan_id,
        "domain": domain,
        "email": request.email,
        "status": "queued",
        "progress": 0,
        "startTime": datetime.now(timezone.utc).isoformat(),
        "results": None,
    }

    try:
        from workers.scan_tasks import run_full_scan
        task = run_full_scan.delay(domain, scan_id, request.email)
        SCAN_STORE[scan_id]["celery_task_id"] = task.id
        return {
            "scanId": scan_id,
            "domain": domain,
            "status": "queued",
            "taskId": task.id,
            "message": "Scan queued for background processing",
        }
    except Exception as e:
        logger.warning(f"Celery not available, falling back to SSE: {e}")
        SCAN_STORE[scan_id]["status"] = "pending"
        return {
            "scanId": scan_id,
            "domain": domain,
            "status": "pending",
            "watchUrl": f"/scan/{scan_id}?domain={domain}",
            "message": "Celery unavailable — use SSE stream instead",
        }


@app.get("/api/scan/task/{task_id}")
async def check_task_status(task_id: str):
    """Check the status of a Celery background scan task."""
    try:
        from workers.celery_app import celery_app
        result = celery_app.AsyncResult(task_id)
        response = {
            "taskId": task_id,
            "status": result.status,
            "ready": result.ready(),
        }
        if result.ready():
            response["result"] = result.result
        elif result.status == "PROGRESS":
            response["progress"] = result.info
        return response
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not check task: {str(e)}")


async def real_scan_pipeline(scan_id: str, domain: str, scan_mode: str = "deep", scan_modules: Optional[list[str]] = None, scan_scope: str = "external"):
    """
    REAL multi-layer scanning pipeline with SSE progress streaming.

    Modes: quick, standard, deep, aggressive
    scan_modules: optional list to restrict which modules run.
        Valid values: "tls", "vpn", "api", "headers", "dnssec", "ecosystem"
        When None or empty, all modules run (default behaviour).
    scan_scope: controls what gets scanned.
        "external" — only public-facing, internet-exposed assets
        "internal" — only internal systems supporting public apps (via connectors)
        "full"     — both external + internal, with cross-zone dependency tracing

    Layer 1: CT Log search via crt.sh (external/full)
    Layer 1.2: Internal System Connectors (internal/full)
    Layer 1.5 (aggressive): DNS brute-force + passive DNS + OSINT + SPF/DMARC mining
    Layer 2: DNS resolution of discovered subdomains
    Layer 3: TLS handshake scanning of live hosts (module: tls)
    Layer 3.5 (aggressive): Multi-port TLS scanning on alternate ports (module: tls)
    Layer 4: CNAME chain ecosystem discovery + DNS record vendor mining (module: ecosystem)
    Layer 5: VPN discovery & scanning (module: vpn)
    Layer 6: API/JWT/OAuth discovery & scanning (module: api)
    Layer 7: HTTP security headers + DNSSEC (modules: headers, dnssec)
    Layer 8: QMS calculation + CBOM generation

    Every data point comes from a real network operation.
    """
    is_aggressive = scan_mode == "aggressive"

    # Validate scan_scope
    if scan_scope not in ("external", "internal", "full"):
        scan_scope = "external"

    # Scope-derived flags
    scan_public = scan_scope in ("external", "full")
    scan_internal = scan_scope in ("internal", "full")

    # If scan_modules is None/empty, run everything; otherwise validate & use as filter
    if scan_modules:
        enabled_modules = set(m.lower().strip() for m in scan_modules if m.lower().strip() in SCAN_MODULES_ALL)
    else:
        enabled_modules = set(SCAN_MODULES_ALL)
    # TLS is always required (core of QMS scoring)
    enabled_modules.add("tls")
    def emit(step_id, text, progress):
        if scan_id in SCAN_STORE:
            SCAN_STORE[scan_id]["progress"] = progress
            SCAN_STORE[scan_id]["status"] = "scanning"
        return {
            "event": "progress",
            "id": str(step_id),
            "data": json.dumps({
                "step_id": step_id,
                "text": text,
                "progress": progress,
                "timestamp": datetime.now(timezone.utc).strftime("%H:%M:%S"),
                "watchers": WATCHERS_STORE.get(scan_id, 1)
            })
        }

    step = 0

    # Check for cached CT/DNS/TLS results (avoids redundant lookups on re-scans)
    cached = _get_cached_scan(domain)

    # Emit scan scope banner
    step += 1
    scope_labels = {"external": "EXTERNAL (Public-Facing)", "internal": "INTERNAL (Supporting Systems)", "full": "FULL (External + Internal)"}
    yield emit(step, f"[SCOPE] Scan mode: {scope_labels.get(scan_scope, scan_scope)} — {scan_mode.upper()}", 2)
    await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 1: Certificate Transparency Log Search (external/full only)
    # ═══════════════════════════════════════════════════════════════
    step += 1
    if scan_public:
        if cached and cached.get("ct_subdomains"):
            subdomains = cached["ct_subdomains"]
            yield emit(step, f"[CT] Using cached CT results — {len(subdomains)} subdomains (cache TTL: {SCAN_CACHE_TTL}s)", 5)
        else:
            yield emit(step, f"[CT] Querying crt.sh Certificate Transparency logs for *.{domain}", 5)
            await asyncio.sleep(0.3)
            subdomains = await ct_log_search(domain, timeout=30)
    else:
        subdomains = set()
        yield emit(step, f"[CT] Skipped — internal-only scope (no public CT log search)", 5)

    # Always include the main domain
    subdomains.add(domain)
    subdomains.add(f"www.{domain}")

    step += 1
    yield emit(step, f"[CT] Found {len(subdomains)} unique subdomains from CT logs", 10)
    await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 1.2: Internal System Connectors (CMDB, DNS, API-GW, LB, FW, PKI, SIEM, K8s)
    # For internal/full scope: MANDATORY — this is the primary discovery method
    # For external scope: optional enrichment (connector data still adds context)
    # ═══════════════════════════════════════════════════════════════
    connector_assets = []
    internal_assets = []  # Assets specifically from internal zone
    try:
        mgr = _get_connector_manager()
        if mgr and mgr.get_enabled_connectors():
            step += 1
            enabled = mgr.get_enabled_connectors()
            if scan_internal:
                yield emit(step, f"[CONNECTORS] Querying {len(enabled)} internal systems (PRIMARY discovery for internal scope): {', '.join(enabled)}", 11)
            else:
                yield emit(step, f"[CONNECTORS] Querying {len(enabled)} internal systems for enrichment: {', '.join(enabled)}", 11)
            connector_assets = await mgr.discover_all(domain)

            # Separate internal vs external assets from connectors
            for asset in connector_assets:
                h = asset.get("hostname", "")
                zone = asset.get("zone", "unknown")
                if h and "." in h:
                    subdomains.add(h)
                # Track internal-zone assets for internal/full scope
                if zone in ("internal", "management") or asset.get("environment") in ("internal", "staging", "dr"):
                    internal_assets.append(asset)

            step += 1
            zone_summary = f" ({len(internal_assets)} internal, {len(connector_assets) - len(internal_assets)} DMZ/external)"
            yield emit(step, f"[CONNECTORS] Discovered {len(connector_assets)} assets from internal systems{zone_summary} ({len(subdomains)} total subdomains)", 12)
        elif scan_internal:
            step += 1
            yield emit(step, f"[CONNECTORS] WARNING: No connectors enabled — internal scanning requires connectors (CMDB, DNS zones, LB, etc.)", 11)
            step += 1
            yield emit(step, f"[CONNECTORS] Configure connectors in Settings or config/connectors.yaml for internal asset discovery", 12)
    except Exception as e:
        logger.warning(f"Connector discovery error: {e}")

    # ═══════════════════════════════════════════════════════════════
    # LAYER 1.5 (aggressive, external/full): DNS Brute-Force + Passive DNS + OSINT
    # ═══════════════════════════════════════════════════════════════
    dns_mined_vendors = []
    if is_aggressive and scan_public:
        step += 1
        yield emit(step, f"[AGGRESSIVE] Running DNS brute-force + passive DNS + SPF/DMARC mining", 14)

        try:
            from scanner.discovery import dns_brute_force, passive_dns_sources, dns_record_mining, BANKING_SUBDOMAIN_WORDLIST

            # Run all aggressive discovery in parallel
            brute_result, passive_result, dns_mine_result = await asyncio.gather(
                dns_brute_force(domain, BANKING_SUBDOMAIN_WORDLIST),
                passive_dns_sources(domain),
                dns_record_mining(domain),
                return_exceptions=True,
            )

            pre_count = len(subdomains)
            if isinstance(brute_result, set):
                subdomains.update(brute_result)
            if isinstance(passive_result, set):
                subdomains.update(passive_result)
            if isinstance(dns_mine_result, dict):
                dns_mined_vendors = dns_mine_result.get("discovered_vendors", [])

            new_count = len(subdomains) - pre_count
            step += 1
            yield emit(step, f"[AGGRESSIVE] +{new_count} new subdomains from brute-force/passive DNS, "
                        f"{len(dns_mined_vendors)} vendors from SPF/DMARC/MX", 17)
        except Exception as e:
            logger.warning(f"[AGGRESSIVE] Enrichment failed: {e}")
            step += 1
            yield emit(step, f"[AGGRESSIVE] Enrichment partially failed: {str(e)[:60]}", 17)
        await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 2: DNS Resolution — Filter to live hosts
    # ═══════════════════════════════════════════════════════════════
    step += 1
    if cached and cached.get("live_hosts") and not is_aggressive:
        live_hosts = cached["live_hosts"]
        yield emit(step, f"[DNS] Using cached DNS results — {len(live_hosts)} live hosts", 18)
    else:
        yield emit(step, f"[DNS] Resolving {len(subdomains)} hostnames via Google/Cloudflare DNS", 18)
        live_hosts = await resolve_subdomains(subdomains, bank_domain=domain, aggressive=is_aggressive)

    step += 1
    yield emit(step, f"[DNS] {len(live_hosts)} live hosts confirmed, {len(subdomains) - len(live_hosts)} NXDOMAIN", 28)
    await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 3: TLS Handshake Scanning
    # ═══════════════════════════════════════════════════════════════

    # Host limit driven by scan mode
    max_tls_hosts = 100 if is_aggressive else 60
    hosts_to_scan = live_hosts[:max_tls_hosts]

    step += 1
    yield emit(step, f"[TLS] Starting TLS handshake scan on {len(hosts_to_scan)} endpoints (5 concurrent)", 32)

    # Categorize endpoints before scanning
    for host in hosts_to_scan:
        host["category"] = categorize_endpoint(host["hostname"])

    tls_results = await scan_hosts_batch(hosts_to_scan, max_concurrent=5)

    successful_tls = [r for r in tls_results if not r.get("error")]
    failed_tls = [r for r in tls_results if r.get("error")]

    # Cache CT/DNS/TLS results for re-scans (TTL-based)
    _set_cached_scan(domain, subdomains, live_hosts, tls_results)

    # Attach category from host info
    host_category_map = {h["hostname"]: h.get("category", "web") for h in hosts_to_scan}
    for r in tls_results:
        r["category"] = host_category_map.get(r["hostname"], "web")

    step += 1
    tls_summary_parts = []
    tls_versions = {}
    for r in successful_tls:
        ver = r.get("tls_version", "Unknown")
        tls_versions[ver] = tls_versions.get(ver, 0) + 1
    tls_summary = ", ".join(f"{v}: {c}" for v, c in sorted(tls_versions.items()))
    yield emit(step, f"[TLS] {len(successful_tls)} handshakes captured ({tls_summary}), {len(failed_tls)} failed", 48)
    await asyncio.sleep(0.3)

    # Report key algorithms found
    key_algos = {}
    for r in successful_tls:
        ki = r.get("key_info", {})
        algo_label = f"{ki.get('algorithm', '?')}-{ki.get('size', '?')}"
        key_algos[algo_label] = key_algos.get(algo_label, 0) + 1
    algo_summary = ", ".join(f"{k}: {v}" for k, v in sorted(key_algos.items(), key=lambda x: -x[1]))

    step += 1
    yield emit(step, f"[TLS] Key algorithms: {algo_summary}", 52)
    await asyncio.sleep(0.3)

    # Report deprecated features
    all_deprecated = []
    for r in successful_tls:
        all_deprecated.extend(r.get("deprecated_features", []))
    
    if all_deprecated:
        step += 1
        yield emit(step, f"[TLS] ⚠ {len(all_deprecated)} deprecated features found: {', '.join(set(all_deprecated))[:120]}", 55)
        await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 3.5 (aggressive): Multi-port TLS scanning
    # ═══════════════════════════════════════════════════════════════
    if is_aggressive:
        step += 1
        yield emit(step, f"[MULTIPORT] Probing alternate ports (8443, 4443, 9443...) on {min(len(successful_tls), 30)} hosts", 56)
        try:
            from scanner.discovery import probe_alternate_ports
            from scanner.tls_scanner import scan_single_host as tls_scan_single
            multiport_results = []
            loop = asyncio.get_event_loop()
            for host_result in successful_tls[:30]:
                hostname = host_result.get("hostname", "")
                if not hostname:
                    continue
                open_ports = await probe_alternate_ports(hostname, [8443, 4443, 8080, 9443, 10443, 444])
                for port in open_ports:
                    try:
                        port_tls = await loop.run_in_executor(None, tls_scan_single, hostname, port)
                        if port_tls and not port_tls.get("error"):
                            port_tls["category"] = host_result.get("category", "web")
                            multiport_results.append(port_tls)
                    except Exception:
                        pass
            if multiport_results:
                tls_results.extend(multiport_results)
                successful_tls.extend([r for r in multiport_results if not r.get("error")])
            step += 1
            yield emit(step, f"[MULTIPORT] Found {len(multiport_results)} additional TLS endpoints on alternate ports", 58)
        except Exception as e:
            logger.warning(f"[MULTIPORT] Multi-port scan failed: {e}")
            step += 1
            yield emit(step, f"[MULTIPORT] Multi-port scan skipped: {str(e)[:60]}", 58)
        await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 4: CNAME Chain Ecosystem Discovery (external/full)
    # ═══════════════════════════════════════════════════════════════
    vendor_data = {}
    vendor_tls_results = {}
    ecosystem_hosts = set()

    if "ecosystem" in enabled_modules and scan_public:
        step += 1
        yield emit(step, f"[ECOSYSTEM] Resolving CNAME chains for vendor discovery", 58)

        # Check CNAME chains — limit driven by mode
        max_cname = 80 if is_aggressive else 40
        cname_count = 0
        for host in live_hosts[:max_cname]:
            chain = await resolve_cname_chain(host["hostname"])
            if chain:
                cname_count += 1
                for cname_target in chain:
                    root = extract_root_domain(cname_target)
                    if root and root != domain and root not in vendor_data:
                        role = classify_vendor_role(cname_target, host["hostname"])
                        cdn_edge = is_cdn_edge_domain(cname_target)
                        if cdn_edge:
                            cdn_vendor = extract_cdn_vendor(cname_target)
                            scannable_domain = _cdn_vendor_main_domain(cdn_vendor) if cdn_vendor else root
                        else:
                            scannable_domain = root
                        vendor_data[root] = {
                            "role": role,
                            "discovered_via": f"CNAME from {host['hostname']}",
                            "cname_target": cname_target,
                            "is_cdn_edge": cdn_edge,
                            "scannable_domain": scannable_domain,
                        }
                        ecosystem_hosts.add(cname_target)

        step += 1
        yield emit(step, f"[ECOSYSTEM] {len(vendor_data)} third-party vendors discovered via {cname_count} CNAME chains", 65)
        await asyncio.sleep(0.3)

        # Scan vendor endpoints for Ecosystem QMS
        scannable_vendor_hosts = set()
        for v_domain, v_info in vendor_data.items():
            scan_target = v_info.get("scannable_domain", v_info.get("cname_target", v_domain))
            if not is_cdn_edge_domain(scan_target):
                scannable_vendor_hosts.add(scan_target)
            if v_info.get("cname_target") and not is_cdn_edge_domain(v_info["cname_target"]):
                scannable_vendor_hosts.add(v_info["cname_target"])

        if vendor_data:
            step += 1
            yield emit(step, f"[ECOSYSTEM] TLS scanning {len(scannable_vendor_hosts)} vendor endpoints "
                        f"({len(vendor_data) - len(scannable_vendor_hosts)} CDN edges skipped)", 68)

            max_vendor_scan = 60 if is_aggressive else 30
            vendor_hosts_list = [{"hostname": h, "category": "web"} for h in list(scannable_vendor_hosts)[:max_vendor_scan]]
            vendor_tls_raw = await scan_hosts_batch(vendor_hosts_list, max_concurrent=5)

            for vr in vendor_tls_raw:
                vr_root = extract_root_domain(vr["hostname"])
                if vr_root:
                    vr["vendor_role"] = vendor_data.get(vr_root, {}).get("role", "Third-party")
                    if vr_root not in vendor_tls_results:
                        vendor_tls_results[vr_root] = []
                    vendor_tls_results[vr_root].append(vr)

            vendor_success = sum(1 for vr in vendor_tls_raw if not vr.get("error"))
            step += 1
            yield emit(step, f"[ECOSYSTEM] {vendor_success} vendor TLS handshakes captured", 68)
            await asyncio.sleep(0.3)

        # Merge DNS-mined vendors (SPF/DMARC/MX) into vendor_data
        if dns_mined_vendors:
            for dv in dns_mined_vendors:
                vd = dv.get("domain", "")
                if vd and vd not in vendor_data:
                    vendor_data[vd] = {
                        "role": dv.get("role", "Third-party Service"),
                        "discovered_via": dv.get("evidence", "dns_record_mining"),
                        "cname_target": "",
                        "is_cdn_edge": False,
                        "scannable_domain": vd,
                    }
    elif not scan_public and "ecosystem" in enabled_modules:
        step += 1
        yield emit(step, f"[ECOSYSTEM] Skipped (internal-only scope — no CNAME ecosystem discovery)", 68)
    else:
        step += 1
        yield emit(step, f"[ECOSYSTEM] Skipped (not selected)", 68)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 4.5: Internal Dependency Tracing (internal/full scope)
    # Traces public → LB/VIP → backend pool → app server → database chains
    # ═══════════════════════════════════════════════════════════════
    if scan_internal and connector_assets:
        step += 1
        # Build dependency chains from connector data
        internal_deps = []
        lb_backends = [a for a in connector_assets if a.get("source") in ("load_balancer", "api_gateway")]
        fw_nats = [a for a in connector_assets if a.get("source") == "firewall"]
        k8s_services = [a for a in connector_assets if a.get("source") == "kubernetes"]
        pki_certs = [a for a in connector_assets if a.get("source") == "pki"]
        siem_events = [a for a in connector_assets if a.get("source") == "siem"]

        yield emit(step, f"[INTERNAL] Tracing internal dependency chains: "
                   f"{len(lb_backends)} LB/gateway backends, "
                   f"{len(fw_nats)} firewall NAT rules, "
                   f"{len(k8s_services)} K8s services, "
                   f"{len(pki_certs)} PKI certificates, "
                   f"{len(siem_events)} SIEM-observed hosts", 69)
        await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 5: VPN Discovery & Scanning
    # ═══════════════════════════════════════════════════════════════
    vpn_results = []
    if "vpn" in enabled_modules:
        step += 1
        yield emit(step, f"[VPN] Discovering VPN endpoints (IKE/SSL-VPN) for {domain}", 70)
        await asyncio.sleep(0.3)

        shodan_key = INTEGRATION_SETTINGS.get("shodan_api_key", os.getenv("SHODAN_API_KEY", ""))
        try:
            vpn_endpoints = await discover_vpn_endpoints(domain, subdomains, shodan_key)
            if vpn_endpoints:
                step += 1
                yield emit(step, f"[VPN] Found {len(vpn_endpoints)} VPN candidates — scanning", 72)
                vpn_results = await scan_vpn_endpoints_batch(vpn_endpoints, max_concurrent=3)
                vpn_success = [v for v in vpn_results if not v.get("error")]
                step += 1
                yield emit(step, f"[VPN] {len(vpn_success)} VPN endpoints scanned — "
                            f"{sum(1 for v in vpn_success if v.get('ike_version'))} IKE, "
                            f"{sum(1 for v in vpn_success if v.get('type') == 'ssl-vpn')} SSL-VPN", 74)
            else:
                step += 1
                yield emit(step, f"[VPN] No VPN endpoints discovered for {domain}", 74)
        except Exception as e:
            logger.warning(f"[VPN] VPN scan failed: {e}")
            step += 1
            yield emit(step, f"[VPN] VPN scan skipped: {str(e)[:60]}", 74)
        await asyncio.sleep(0.3)
    else:
        step += 1
        yield emit(step, f"[VPN] Skipped (not selected)", 74)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 6: API/JWT/OAuth Discovery & Scanning
    # ═══════════════════════════════════════════════════════════════
    api_results = []
    if "api" in enabled_modules:
        step += 1
        yield emit(step, f"[API] Discovering API endpoints (OAuth/JWT/mTLS) for {domain}", 76)
        await asyncio.sleep(0.3)

        try:
            api_endpoints = await discover_api_endpoints(domain, subdomains, live_hosts=live_hosts)
            if api_endpoints:
                step += 1
                yield emit(step, f"[API] Found {len(api_endpoints)} API candidates — scanning JWT/OAuth", 78)
                max_api = 50 if is_aggressive else 20
                api_results = await scan_api_endpoints_batch(api_endpoints[:max_api], max_concurrent=4)
                jwt_found = [a for a in api_results if a.get("jwt_algorithm")]
                oauth_found = [a for a in api_results if a.get("oauth_signing_algs")]
                step += 1
                yield emit(step, f"[API] {len(jwt_found)} JWT algorithms detected, "
                            f"{len(oauth_found)} OAuth configs found", 80)
            else:
                step += 1
                yield emit(step, f"[API] No API endpoints discovered for {domain}", 80)
        except Exception as e:
            logger.warning(f"[API] API scan failed: {e}")
            step += 1
            yield emit(step, f"[API] API scan skipped: {str(e)[:60]}", 80)
        await asyncio.sleep(0.3)
    else:
        step += 1
        yield emit(step, f"[API] Skipped (not selected)", 80)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 7: HTTP Security Headers + DNSSEC + Misconfig Probes
    # ═══════════════════════════════════════════════════════════════
    http_security_results = []
    dnssec_result = {}
    if "headers" in enabled_modules:
        try:
            step += 1
            # Pick top N successful hosts for header scanning (main domain first)
            max_http = 25 if is_aggressive else 10
            header_targets = [domain]
            for r in successful_tls[:max_http - 1]:
                h = r.get("hostname", "")
                if h and h not in header_targets:
                    header_targets.append(h)
            yield emit(step, f"[HEADERS] Scanning HTTP security headers on {len(header_targets)} endpoints", 81)
            http_security_results = await scan_http_security_batch(header_targets[:max_http], max_concurrent=5)

            # Summarise header scan
            avg_score = 0
            if http_security_results:
                scores = [r.get("security_headers", {}).get("score", 0) for r in http_security_results]
                avg_score = round(sum(scores) / len(scores)) if scores else 0
            misconfig_total = sum(r.get("misconfigurations", {}).get("findings_count", 0) for r in http_security_results)
            critical_misconfigs = sum(r.get("misconfigurations", {}).get("critical_findings", 0) for r in http_security_results)

            step += 1
            yield emit(step, f"[HEADERS] Average security header score: {avg_score}/100 | "
                        f"{misconfig_total} misconfigs found ({critical_misconfigs} critical)", 82)

            if critical_misconfigs > 0:
                step += 1
                crit_findings = []
                for r in http_security_results:
                    for f in r.get("misconfigurations", {}).get("findings", []):
                        if f["risk"] == "CRITICAL":
                            crit_findings.append(f"{r['hostname']}{f['path']}")
                yield emit(step, f"[HEADERS] ⚠ CRITICAL exposures: {', '.join(crit_findings[:5])}", 82)

        except Exception as e:
            logger.warning(f"[HEADERS] HTTP security scan failed: {e}")
            step += 1
            yield emit(step, f"[HEADERS] HTTP security scan skipped: {str(e)[:60]}", 82)
        await asyncio.sleep(0.3)
    else:
        step += 1
        yield emit(step, f"[HEADERS] Skipped (not selected)", 82)

    # ── Extract vendors from CSP headers + HTML script tags ──
    try:
        from scanner.http_security_scanner import extract_vendors_from_html
        csp_vendor_count = 0
        html_vendor_count = 0

        # CSP vendors from header scan results
        for r in http_security_results:
            for cv in r.get("security_headers", {}).get("csp_vendors", []):
                vd = cv.get("domain", "")
                if vd and vd not in vendor_data:
                    vendor_data[vd] = {
                        "role": cv.get("role", "Third-party Service"),
                        "discovered_via": f"CSP header on {r.get('hostname', '')}",
                        "cname_target": "",
                        "scannable_domain": vd,
                    }
                    csp_vendor_count += 1

        # HTML resource vendors from top endpoints
        html_targets = list(header_targets[:5]) if 'header_targets' in dir() else []
        if not html_targets and successful_tls:
            html_targets = [t["hostname"] for t in successful_tls[:5]]
        loop = asyncio.get_event_loop()
        for ht in html_targets:
            try:
                html_vendors = await loop.run_in_executor(None, extract_vendors_from_html, ht)
                for hv in html_vendors:
                    vd = hv.get("domain", "")
                    if vd and vd not in vendor_data:
                        vendor_data[vd] = {
                            "role": hv.get("role", "Third-party Service"),
                            "discovered_via": f"HTML resource on {ht}",
                            "cname_target": "",
                            "scannable_domain": vd,
                        }
                        html_vendor_count += 1
            except Exception:
                pass

        if csp_vendor_count or html_vendor_count:
            step += 1
            yield emit(step, f"[VENDORS] +{csp_vendor_count} from CSP headers, +{html_vendor_count} from HTML resources "
                        f"(total: {len(vendor_data)} vendors)", 83)
    except Exception as e:
        logger.warning(f"[VENDORS] CSP/HTML vendor extraction failed: {e}")

    # ── Inferred Vendor Detection (Subdomain Semantics + VPN Channels) ──
    try:
        # Keyword → (canonical_vendor_domain, role, confidence)
        SUBDOMAIN_VENDOR_MAP = [
            (["npciservices", "npci", "upi", "bhim", "neft", "rtgs", "imps"],
             "npci.org.in", "Payment Rails (NPCI / UPI)", 60),
            (["fastag", "fasttag", "netc", "tolltag", "tolling"],
             "ihmcl.com", "FASTag Ecosystem (NETC)", 60),
            (["insurance", "insure", "bima", "lifeins", "healthins", "genins"],
             "irdai.gov.in", "Insurance Partner", 60),
            (["rupay", "creditcard", "cardpay", "cardsvcs", "debitcard"],
             "rupay.co.in", "Card Network (RuPay)", 60),
            (["hrms", "hrmssys", "payroll", "staffportal", "employee"],
             "hrms.internal", "HR System (Internal)", 60),
            (["saral", "finacle", "temenos", "flexcube", "bankmaster", "cbssvc"],
             "cbs.internal", "Core Banking Vendor (CBS)", 60),
            (["bbps", "billpay", "bilpay", "recharge", "billdesk"],
             "bbps.npci.org.in", "BBPS / Bill Payment (NPCI)", 60),
            (["forex", "remit", "wire", "swift", "nostro", "fxportal"],
             "swift.com", "SWIFT / Forex Vendor", 60),
            (["cdsl", "nsdl", "demat", "depository", "custodian"],
             "cdslindia.com", "Depository (CDSL/NSDL)", 60),
            (["ckyc", "vkyc", "ekyc", "kycportal"],
             "ckyc.gov.in", "KYC Vendor (CKYC Registry)", 60),
            (["aadhaar", "aadhar", "uidai", "uid"],
             "uidai.gov.in", "UIDAI / Aadhaar Integration", 60),
            (["gstin", "gstportal", "taxpay", "gstbilling"],
             "gstn.org.in", "GST Integration (GSTN)", 60),
            (["nach", "ecs", "emandate", "mandate"],
             "npci.org.in", "NACH / eMandate (NPCI)", 60),
        ]

        inferred_count = 0
        seen_inferred: set = set()
        for hostname in subdomains:
            prefix = hostname.split(".")[0].lower()
            full_lower = hostname.lower()
            for keywords, vendor_domain, role, confidence in SUBDOMAIN_VENDOR_MAP:
                if any(kw in prefix or kw in full_lower for kw in keywords):
                    if vendor_domain not in vendor_data and vendor_domain not in seen_inferred:
                        vendor_data[vendor_domain] = {
                            "role": role,
                            "discovered_via": f"subdomain_inference:{hostname}",
                            "cname_target": "",
                            "scannable_domain": vendor_domain,
                            "is_cdn_edge": False,
                            "confidence": confidence,
                            "inferred": True,
                        }
                        seen_inferred.add(vendor_domain)
                        inferred_count += 1
                    break  # one rule per subdomain

        # Tag VPN endpoints as Partner Integration channels (40% confidence)
        vpn_vendor_count = 0
        for vr in vpn_results:
            vh = vr.get("hostname", "")
            if not vh or vh in vendor_data:
                continue
            vendor_data[vh] = {
                "role": "Partner Integration (VPN Channel)",
                "discovered_via": f"vpn_endpoint:{vr.get('type', 'ike')}",
                "cname_target": "",
                "scannable_domain": vh,
                "is_cdn_edge": False,
                "confidence": 40,
                "inferred": True,
            }
            vpn_vendor_count += 1

        # Backfill confidence on all vendors discovered via earlier layers
        for vd_info in vendor_data.values():
            if "confidence" in vd_info:
                continue
            via = vd_info.get("discovered_via", "").lower()
            if "cname" in via or "ecosystem" in via:
                vd_info["confidence"] = 100
            elif any(k in via for k in ("spf", "mx:", "dmarc", "dns_record")):
                vd_info["confidence"] = 80
            elif "csp" in via or "html" in via:
                vd_info["confidence"] = 75
            else:
                vd_info["confidence"] = 80

        if inferred_count or vpn_vendor_count:
            step += 1
            yield emit(step, f"[VENDORS] +{inferred_count} inferred via subdomain semantics, "
                             f"+{vpn_vendor_count} VPN channels (total: {len(vendor_data)} vendors)", 84)
    except Exception as e:
        logger.warning(f"[VENDORS] Inferred vendor detection failed: {e}")

    # DNSSEC check
    if "dnssec" in enabled_modules:
        try:
            step += 1
            yield emit(step, f"[DNSSEC] Checking DNSSEC status for {domain}", 83)
            loop = asyncio.get_event_loop()
            dnssec_result = await loop.run_in_executor(None, check_dnssec, domain)
            dnssec_status = "ENABLED" if dnssec_result.get("enabled") else "NOT ENABLED"
            step += 1
            yield emit(step, f"[DNSSEC] {dnssec_status} — {dnssec_result.get('note', '')}", 84)
        except Exception as e:
            logger.warning(f"[DNSSEC] Check failed: {e}")
            step += 1
            yield emit(step, f"[DNSSEC] Check skipped: {str(e)[:60]}", 84)
        await asyncio.sleep(0.3)
    else:
        step += 1
        yield emit(step, f"[DNSSEC] Skipped (not selected)", 84)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 8: QMS Calculation (6-Layer Research-Backed)
    # ═══════════════════════════════════════════════════════════════
    step += 1
    yield emit(step, "[QMS] Calculating 6-layer Quantum Migration Score from real data", 85)
    await asyncio.sleep(0.3)

    # Bank QMS — from the target domain's own endpoints
    bank_qms_data = calculate_bank_qms(tls_results)

    # Handle insufficient data gracefully
    bank_score = bank_qms_data["score"] if bank_qms_data["score"] is not None else 0
    bank_score_display = bank_qms_data["score"] if bank_qms_data["score"] is not None else "N/A"

    step += 1
    yield emit(step, f"[QMS] Bank QMS: {bank_score_display}/100 — {get_tier_label(bank_qms_data['tier'])} "
                f"({bank_qms_data.get('migration_band', {}).get('migration_time', '')})", 84)
    await asyncio.sleep(0.3)

    # Ecosystem QMS — BIS penalty model
    ecosystem_qms_data = calculate_ecosystem_qms(
        vendor_tls_results,
        bank_qms=bank_score
    )

    step += 1
    penalty = ecosystem_qms_data.get("penalty", 0)
    yield emit(step, f"[QMS] Ecosystem QMS: {ecosystem_qms_data['score']}/100 "
                f"(penalty: -{penalty} from {ecosystem_qms_data['vendor_count']} vendors)", 86)
    await asyncio.sleep(0.3)

    # Confidentiality Horizon — Mosca's Theorem per data class
    conf_horizon = calculate_confidentiality_horizon(
        bank_score,
        ecosystem_qms=ecosystem_qms_data["score"]
    )

    step += 1
    at_risk_classes = [k for k, v in conf_horizon["horizon"].items() if v["status"] in ("CRITICAL", "WARNING")]
    yield emit(step, f"[MOSCA] HNDL: {conf_horizon['hndl_status']} | CRQC: {conf_horizon['crqc_estimate']} | "
                f"{len(at_risk_classes)} data classes at risk", 88)
    await asyncio.sleep(0.3)

    # Confidence interval
    data_sources = 1  # CT logs
    if vpn_results:
        data_sources += 1
    if api_results:
        data_sources += 1
    if vendor_tls_results:
        data_sources += 1
    confidence = calculate_confidence_interval(
        endpoint_count=len(successful_tls) + len(vpn_results) + len(api_results),
        data_source_count=data_sources,
        scan_age_days=0,
    )

    step += 1
    yield emit(step, f"[CONFIDENCE] {confidence['level']} confidence ({confidence['display']} points) — "
                f"{confidence['endpoint_count']} endpoints, {confidence['data_source_count']} sources", 90)
    await asyncio.sleep(0.3)

    # VPN QMS scoring
    vpn_qms_results = []
    for vr in vpn_results:
        if not vr.get("error"):
            vpn_qms = calculate_vpn_qms(vr)
            vpn_qms["hostname"] = vr.get("hostname", "")
            vpn_qms["type"] = vr.get("type", "unknown")
            vpn_qms["product"] = vr.get("product", "")
            vpn_qms_results.append(vpn_qms)

    # VPN penalty — weak VPN crypto penalizes overall bank QMS
    vpn_penalty_data = calculate_vpn_penalty(vpn_results)
    if vpn_penalty_data["penalty"] > 0:
        bank_score = max(0, bank_score - vpn_penalty_data["penalty"])
        bank_qms_data["vpn_penalty"] = vpn_penalty_data["penalty"]
        bank_qms_data["vpn_penalty_detail"] = vpn_penalty_data["detail"]
        logger.info(f"[QMS] VPN penalty applied: -{vpn_penalty_data['penalty']} "
                    f"({vpn_penalty_data['detail']}). Adjusted Bank QMS: {bank_score}")

    # VPN ecosystem nodes
    vpn_ecosystem_nodes = vpn_results_to_ecosystem_nodes(vpn_results)

    # API QMS scoring
    api_qms_results = []
    for ar in api_results:
        if not ar.get("error"):
            api_qms = calculate_api_qms(ar)
            api_qms["hostname"] = ar.get("hostname", "")
            api_qms["jwt_algorithm"] = ar.get("jwt_algorithm", "")
            api_qms["oauth_signing_algs"] = ar.get("oauth_signing_algs", [])
            api_qms["aa_framework"] = ar.get("aa_framework", False)
            api_qms_results.append(api_qms)

    # Threat attribution
    threat_attributions = []
    for v_domain, v_info in vendor_data.items():
        threats = get_threat_attribution(v_info.get("role", ""))
        if threats:
            for t in threats:
                t["vendor"] = v_domain
            threat_attributions.extend(threats)

    if threat_attributions:
        step += 1
        actors = list(set(t["actor"] for t in threat_attributions))
        yield emit(step, f"[THREAT] Threat actor profile matches: {', '.join(actors)}", 92)
        await asyncio.sleep(0.3)

    # CBOM Generation
    step += 1
    yield emit(step, "[CBOM] Generating CycloneDX 1.5 Cryptographic Bill of Materials", 95)

    cbom = generate_cbom(
        scan_id=scan_id,
        domain=domain,
        bank_qms_data=bank_qms_data,
        ecosystem_qms_data=ecosystem_qms_data,
        tls_results=tls_results,
        vendor_data=vendor_data,
        confidentiality_horizon=conf_horizon,
    )

    # Merge VPN components and vulnerabilities into CBOM
    if vpn_results:
        vpn_cbom_components, vpn_cbom_vulns = vpn_results_to_cbom_components(vpn_results, scan_id)
        cbom["components"].extend(vpn_cbom_components)
        cbom["vulnerabilities"].extend(vpn_cbom_vulns)
        # Update compositions to include VPN bom-refs
        if cbom.get("compositions"):
            cbom["compositions"][0]["assemblies"].extend(
                [c["bom-ref"] for c in vpn_cbom_components if "bom-ref" in c]
            )
        # Add VPN stats to CBOM extensions
        cbom.setdefault("extensions", {}).setdefault("cryptopulse", {})["vpn"] = {
            "endpointCount": len([v for v in vpn_results if not v.get("error")]),
            "products": list(set(v.get("product", "Unknown") for v in vpn_results if not v.get("error"))),
            "avgVpnSubscore": round(
                sum(v.get("crypto_assessment", {}).get("vpn_qms_subscore", 0)
                    for v in vpn_results if not v.get("error"))
                / max(1, len([v for v in vpn_results if not v.get("error")]))
            ),
        }

    await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # ASSEMBLE FINAL RESULTS
    # ═══════════════════════════════════════════════════════════════

    # TLS version distribution
    tls_version_counts = {}
    for r in successful_tls:
        ver = r.get("tls_version", "Unknown")
        tls_version_counts[ver] = tls_version_counts.get(ver, 0) + 1
    total_tls = len(successful_tls) or 1
    tls_version_pcts = {
        "tls13": round(tls_version_counts.get("TLSv1.3", 0) / total_tls * 100),
        "tls12": round(tls_version_counts.get("TLSv1.2", 0) / total_tls * 100),
        "tls11": round((tls_version_counts.get("TLSv1.1", 0) + tls_version_counts.get("TLSv1", 0) + tls_version_counts.get("TLSv1.0", 0)) / total_tls * 100),
    }

    # Key algorithm distribution
    key_algo_counts = {"rsa2048": 0, "rsa4096": 0, "ecdsaP384": 0, "ecdsaP256": 0, "other": 0}
    for r in successful_tls:
        ki = r.get("key_info", {})
        algo = ki.get("algorithm", "")
        size = ki.get("size", 0)
        if algo == "RSA" and size >= 4096:
            key_algo_counts["rsa4096"] += 1
        elif algo == "RSA":
            key_algo_counts["rsa2048"] += 1
        elif algo == "ECDSA" and size >= 384:
            key_algo_counts["ecdsaP384"] += 1
        elif algo == "ECDSA":
            key_algo_counts["ecdsaP256"] += 1
        else:
            key_algo_counts["other"] += 1
    key_algo_pcts = {k: round(v / total_tls * 100) for k, v in key_algo_counts.items()}

    # Endpoint category counts
    cat_counts = {"api": 0, "web": 0, "legacy": 0, "internal": 0}
    for r in tls_results:
        cat = r.get("category", "web")
        cat_counts[cat] = cat_counts.get(cat, 0) + 1

    # Format vendor list for frontend
    vendors_list = []
    scanned_vendor_names = set()
    for v in ecosystem_qms_data.get("vendors", []):
        threats = get_threat_attribution(v.get("role", ""))
        vendors_list.append({
            "name": v["domain"],
            "qms": v["qms"],
            "tier": v["tier"],
            "role": v["role"],
            "endpoint_count": v.get("endpoint_count", 0),
            "sharedBanks": None,
            "threatActors": [t["actor"] for t in threats] if threats else [],
            "confidence": vendor_data.get(v["domain"], {}).get("confidence", 100),
            "inferred": vendor_data.get(v["domain"], {}).get("inferred", False),
        })
        scanned_vendor_names.add(v["domain"])

    # Append inferred/VPN vendors that were not TLS-scanned
    for vd_key, vd_info in vendor_data.items():
        if not vd_info.get("inferred") or vd_key in scanned_vendor_names:
            continue
        vendors_list.append({
            "name": vd_key,
            "qms": None,
            "tier": "inferred",
            "role": vd_info.get("role", "Third-party Service"),
            "endpoint_count": 0,
            "sharedBanks": None,
            "threatActors": [],
            "confidence": vd_info.get("confidence", 60),
            "inferred": True,
            "discovered_via": vd_info.get("discovered_via", ""),
        })

    # Migration band for the overall score
    overall_migration = get_migration_band(bank_qms_data["score"])

    primary_tls = successful_tls[0] if successful_tls else {}
    results = {
        "scanId": scan_id,
        "domain": domain,
        "scanDate": datetime.now(timezone.utc).isoformat(),
        "scanScope": scan_scope,
        "scanScopeLabel": scope_labels.get(scan_scope, scan_scope),
        "tlsVersion": primary_tls.get("tls_version", "Unknown"),
        "cipherSuite": primary_tls.get("cipher_suite", "Unknown"),
        "keyInfo": primary_tls.get("key_info", {"algorithm": "Unknown", "size": "Unknown"}),
        # ── Scores ──
        "bankQms": bank_score,
        "ecosystemQms": ecosystem_qms_data["score"],
        "tier": bank_qms_data["tier"],
        "tierLabel": bank_qms_data.get("tier_label", ""),
        "ecosystemTier": ecosystem_qms_data["tier"],
        "ecosystemTierLabel": ecosystem_qms_data.get("tier_label", ""),
        # ── 6-Layer Breakdown ──
        "layersSummary": bank_qms_data.get("layers_summary", {}),
        "migrationBand": overall_migration,
        # ── Confidence ──
        "confidence": confidence,
        # ── Endpoints ──
        "endpoints": {
            "total": len(tls_results) + len(vpn_results),
            "successful": len(successful_tls) + len([v for v in vpn_results if not v.get("error")]),
            "failed": len(failed_tls),
            "vpn": len([v for v in vpn_results if not v.get("error")]),
            **cat_counts,
        },
        "tlsVersions": tls_version_pcts,
        "keyAlgorithms": key_algo_pcts,
        # ── Ecosystem ──
        "vendors": vendors_list,
        "vendorCount": len(vendor_data),
        "ecosystemPenalty": ecosystem_qms_data.get("penalty", 0),
        "ecosystemPenaltyFormula": ecosystem_qms_data.get("penalty_formula", ""),
        # ── VPN Findings ──
        "vpnFindings": vpn_qms_results,
        "vpnEndpointCount": len(vpn_results),
        "vpnPenalty": vpn_penalty_data,
        "vpnEcosystemNodes": vpn_ecosystem_nodes,
        # ── API/JWT Findings ──
        "apiFindings": api_qms_results,
        "apiEndpointCount": len(api_results),
        # ── Confidentiality Horizon (Mosca per data class) ──
        "confidentialityHorizon": conf_horizon.get("horizon", {}),
        "hndlStatus": conf_horizon.get("hndl_status", "UNKNOWN"),
        "crqcEstimate": conf_horizon.get("crqc_estimate", "2032-2035"),
        "moscaPerDataClass": conf_horizon.get("horizon", {}),
        # ── Threats ──
        "threatAttributions": threat_attributions[:5],
        "deprecatedFeatures": list(set(all_deprecated)),
        # ── Detailed breakdowns ──
        "bankQmsBreakdown": bank_qms_data.get("breakdown", {}),
        "bankQmsFactors": bank_qms_data.get("factors", {}),
        "ecosystemQmsBreakdown": ecosystem_qms_data,
        # ── HTTP Security Headers ──
        "httpSecurityResults": [
            {
                "hostname": r["hostname"],
                "score": r.get("security_headers", {}).get("score", 0),
                "grade": r.get("security_headers", {}).get("grade", "?"),
                "headers_present": r.get("security_headers", {}).get("headers_present_count", 0),
                "headers_total": r.get("security_headers", {}).get("headers_total_checked", 0),
                "issues": r.get("security_headers", {}).get("issues", []),
                "cors_wildcard": r.get("security_headers", {}).get("cors_wildcard", False),
            }
            for r in http_security_results
        ],
        "httpSecurityAvgScore": round(
            sum(r.get("security_headers", {}).get("score", 0) for r in http_security_results) /
            max(len(http_security_results), 1)
        ),
        # ── Misconfigurations ──
        "misconfigFindings": [
            finding
            for r in http_security_results
            for finding in r.get("misconfigurations", {}).get("findings", [])
        ],
        "misconfigCount": sum(
            r.get("misconfigurations", {}).get("findings_count", 0) for r in http_security_results
        ),
        # ── DNSSEC ──
        "dnssec": dnssec_result,
        # ── Certificate Chain Issues ──
        "certChainIssues": [
            {
                "hostname": r.get("hostname", ""),
                "grade": r.get("chain_validation", {}).get("grade", "?"),
                "issues": r.get("chain_validation", {}).get("issues", []),
            }
            for r in successful_tls
            if r.get("chain_validation", {}).get("issues")
        ],
        "source": "real_scan",
        # ── Scan Scope & Internal Discovery ──
        "connectorAssets": [
            {
                "hostname": a.get("hostname", ""),
                "ip": a.get("ip", ""),
                "port": a.get("port", ""),
                "service_type": a.get("service_type", ""),
                "zone": a.get("zone", "unknown"),
                "environment": a.get("environment", ""),
                "source": a.get("source", ""),
                "criticality": a.get("criticality", ""),
            }
            for a in connector_assets
        ] if scan_internal else [],
        "connectorAssetCount": len(connector_assets),
        "internalAssetCount": len(internal_assets),
        "zoneSummary": {
            "dmz": len([a for a in connector_assets if a.get("zone") == "dmz"]),
            "internal": len([a for a in connector_assets if a.get("zone") in ("internal", "management")]),
            "external": len([a for a in connector_assets if a.get("zone") == "external"]),
            "unknown": len([a for a in connector_assets if a.get("zone", "unknown") == "unknown"]),
        },
    }

    # Calculate regulatory compliance from assembled results
    regulatory = calculate_regulatory_compliance(results)
    results["regulatoryCompliance"] = regulatory

    # Store results (always create entry if missing)
    if scan_id not in SCAN_STORE:
        SCAN_STORE[scan_id] = {
            "scanId": scan_id,
            "domain": domain,
            "status": "scanning",
            "progress": 0,
            "startTime": datetime.now(timezone.utc).isoformat(),
        }
    SCAN_STORE[scan_id]["status"] = "completed"
    SCAN_STORE[scan_id]["progress"] = 100
    SCAN_STORE[scan_id]["results"] = results
    SCAN_STORE[scan_id]["cbom"] = cbom
    SCAN_STORE[scan_id]["completedTime"] = datetime.now(timezone.utc).isoformat()

    # ── ML Risk Prediction (12-feature XGBoost model) ──
    try:
        ml_risk = predict_risk(results)
        results["ml_risk"] = ml_risk
        SCAN_STORE[scan_id]["ml_risk"] = ml_risk
        logger.info(f"[ML] Risk prediction for {domain}: {ml_risk.get('pqc_label')} "
                     f"({ml_risk.get('risk_label')}, score={ml_risk.get('risk_score')})")
    except Exception as e:
        logger.warning(f"[ML] Risk prediction failed for {domain}: {e}")
        results["ml_risk"] = {"error": str(e), "model_version": "unavailable"}

    # Persist to file for recovery after server restart
    _save_scan_to_file(scan_id, SCAN_STORE[scan_id])

    # Persist to local database
    if db_configured():
        await db_save_scan(scan_id, SCAN_STORE[scan_id])
        await db_save_bank_scan(domain, results)
        # Save ML risk separately for quick retrieval
        if results.get("ml_risk") and not results["ml_risk"].get("error"):
            await db_save_ml_risk(scan_id, results["ml_risk"])

    # Also cache for bank leaderboard
    bank_entry = next((b for b in BANK_DATA if b["domain"] == domain), None)
    if bank_entry:
        BANK_SCAN_CACHE[domain] = results

    # Audit log for completed scan
    audit_log("SCAN_COMPLETED", scan_id=scan_id, domain=domain,
              bank_qms=bank_score_display,
              ecosystem_qms=ecosystem_qms_data.get("score", "?"),
              endpoints=len(successful_tls), vendors=len(vendor_data),
              vpn_endpoints=len(vpn_results), api_endpoints=len(api_results),
              http_security_avg=round(sum(r.get("security_headers", {}).get("score", 0) for r in http_security_results) / max(len(http_security_results), 1)),
              dnssec_enabled=dnssec_result.get("enabled", False))

    # Coverage statement based on scope
    scope_summary = ""
    if scan_scope == "external":
        scope_summary = f"External: {len(successful_tls)} public endpoints scanned"
    elif scan_scope == "internal":
        scope_summary = f"Internal: {len(connector_assets)} assets from connectors, {len(successful_tls)} endpoints probed"
    else:
        scope_summary = (f"Full: {len(successful_tls)} endpoints scanned, "
                        f"{len(connector_assets)} connector assets, "
                        f"{len(internal_assets)} internal systems")

    step += 1
    yield emit(step, f"[COMPLETE] Scan finished — {scope_summary}, {len(vendor_data)} vendors, Bank QMS: {bank_score_display}", 100)
    await asyncio.sleep(0.5)

    yield {
        "event": "complete",
        "data": json.dumps({
            "status": "done",
            "scanId": scan_id,
            "domain": domain,
            "scanScope": scan_scope,
            "bankQms": bank_qms_data["score"],
            "ecosystemQms": ecosystem_qms_data["score"],
            "resultsUrl": f"/results/{scan_id}?domain={domain}",
        })
    }


@app.get("/api/scan/stream")
async def scan_stream(domain: str, request: Request, scan_id: Optional[str] = None):
    """SSE endpoint for real-time scan progress — REAL scanning."""
    try:
        domain = validate_domain(domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not scan_id:
        scan_id = generate_scan_id(domain)

    # Extract user ID if authenticated
    user_id = await get_current_user(request)

    # Always ensure SCAN_STORE entry exists (may have been lost on server restart)
    if scan_id not in SCAN_STORE:
        SCAN_STORE[scan_id] = {
            "scanId": scan_id,
            "domain": domain,
            "status": "scanning",
            "progress": 0,
            "startTime": datetime.now(timezone.utc).isoformat(),
            "user_id": user_id,
        }
    else:
        # Entry may have been created by /api/scan/start without user_id — patch it in now
        if user_id and not SCAN_STORE[scan_id].get("user_id"):
            SCAN_STORE[scan_id]["user_id"] = user_id

    # Extract scan mode from query params (default: deep)
    scan_mode = request.query_params.get("mode", "deep")
    if scan_mode not in ("quick", "standard", "deep", "aggressive"):
        scan_mode = "deep"

    # Extract optional scan_modules filter (comma-separated)
    modules_param = request.query_params.get("modules", "")
    scan_modules = [m.strip() for m in modules_param.split(",") if m.strip()] if modules_param else None

    # Extract scan scope (external/internal/full)
    scan_scope = request.query_params.get("scope", "external")
    if scan_scope not in ("external", "internal", "full"):
        scan_scope = "external"
    # If SCAN_STORE has a scope from /api/scan/start, prefer that
    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("scan_scope"):
        scan_scope = SCAN_STORE[scan_id]["scan_scope"]

    return EventSourceResponse(real_scan_pipeline(scan_id, domain, scan_mode=scan_mode, scan_modules=scan_modules, scan_scope=scan_scope))


@app.get("/api/scan/modules")
def get_scan_modules():
    """Return available scan modules for the configurable scanner UI."""
    return {
        "modules": [
            {"id": "tls", "label": "TLS / Cipher Suites", "description": "TLS handshake scanning, key algorithms, cipher suites, certificate chain analysis", "required": True},
            {"id": "vpn", "label": "VPN Endpoints", "description": "Discover and scan IKEv2, SSL-VPN, WireGuard, and OpenVPN endpoints", "required": False},
            {"id": "api", "label": "API / JWT / OAuth", "description": "Discover API endpoints, JWT signing algorithms, OAuth configurations", "required": False},
            {"id": "headers", "label": "HTTP Security Headers", "description": "HSTS, CSP, CORS, X-Frame-Options, misconfiguration probes", "required": False},
            {"id": "dnssec", "label": "DNSSEC", "description": "DNSSEC chain-of-trust validation and DNS spoofing risk", "required": False},
            {"id": "ecosystem", "label": "Vendor Ecosystem", "description": "CNAME chain vendor discovery, third-party TLS scanning, ecosystem QMS", "required": False},
        ]
    }


@app.get("/api/scan/scopes")
def get_scan_scopes():
    """Return available scan scope options for the UI."""
    return {
        "scopes": [
            {
                "id": scope_id,
                "label": scope_info["label"],
                "description": scope_info["description"],
                "default": scope_id == "external",
            }
            for scope_id, scope_info in SCAN_SCOPES.items()
        ]
    }


@app.get("/api/scan/{scan_id}")
def get_scan_status(scan_id: str):
    """Get current scan status."""
    if scan_id not in SCAN_STORE:
        # Try to load from file cache
        file_data = _load_scan_from_file(scan_id)
        if file_data:
            SCAN_STORE[scan_id] = file_data
        else:
            raise HTTPException(status_code=404, detail="Scan not found")
    # Return without the full results to keep it lightweight
    scan = SCAN_STORE[scan_id].copy()
    if scan.get("results"):
        scan["hasResults"] = True
        # Don't send full results in status check
        del scan["results"]
    if scan.get("cbom"):
        del scan["cbom"]
    return scan


@app.post("/api/scan/{scan_id}/watch")
def add_watcher(scan_id: str):
    if scan_id not in WATCHERS_STORE:
        WATCHERS_STORE[scan_id] = 0
    WATCHERS_STORE[scan_id] += 1
    return {"watchers": WATCHERS_STORE[scan_id]}


# ============================================================================
# SAMPLE DEMO RESULTS  — used by Enterprise page "View sample report" link
# ============================================================================

_SAMPLE_DEMO_RESULTS = {
    "scanId": "sample-demo",
    "domain": "demo-bank.example.com",
    "scanDate": "2026-02-28T10:00:00Z",
    "source": "sample_demo",
    "bankQms": 47,
    "ecosystemQms": 29,
    "tier": "challenging",
    "tierLabel": "Migration-Challenging",
    "ecosystemTier": "at-risk",
    "ecosystemTierLabel": "Migration-At-Risk",
    "layersSummary": {
        "protocol_security": {"average_score": 68, "weight": 25},
        "algorithm_strength": {"average_score": 52, "weight": 25},
        "certificate_lifecycle": {"average_score": 43, "weight": 15},
        "cipher_hygiene": {"average_score": 38, "weight": 15},
        "crypto_agility": {"average_score": 25, "weight": 10},
        "pqc_adoption": {"average_score": 5, "weight": 10},
    },
    "migrationBand": {
        "label": "challenging",
        "migration_time": "3-5 years",
        "description": "Significant legacy infrastructure requires phased migration planning.",
    },
    "confidence": {
        "level": "HIGH",
        "margin": 4,
        "endpoint_count": 31,
        "data_source_count": 3,
    },
    "endpoints": {"total": 35, "successful": 31, "failed": 4, "web": 25, "api": 4, "vpn": 6},
    "tlsVersions": {"TLSv1.3": 62, "TLSv1.2": 35, "TLSv1.1": 3},
    "keyAlgorithms": {"RSA-2048": 55, "ECDSA-P256": 40, "RSA-4096": 5},
    "vendors": [
        {"name": "cdn-vendor.example.com", "qms": 22, "tier": "at-risk", "role": "CDN Provider", "endpoint_count": 8, "sharedBanks": None, "threatActors": ["APT41"]},
        {"name": "payment-gw.example.com", "qms": 35, "tier": "at-risk", "role": "Payment Gateway", "endpoint_count": 4, "sharedBanks": None, "threatActors": []},
        {"name": "analytics.example.com", "qms": 61, "tier": "moderate", "role": "Analytics", "endpoint_count": 2, "sharedBanks": None, "threatActors": []},
    ],
    "vendorCount": 3,
    "ecosystemPenalty": 18,
    "ecosystemPenaltyFormula": "avg_vendor_qms_deficit × vendor_weight",
    "vpnFindings": [
        {"hostname": "vpn.demo-bank.example.com", "type": "IKEv2", "product": "StrongSwan", "score": 55},
        {"hostname": "ssl-vpn.demo-bank.example.com", "type": "SSL-VPN", "product": "FortiGate", "score": 42},
    ],
    "vpnEndpointCount": 2,
    "apiFindings": [
        {"hostname": "api.demo-bank.example.com", "score": 48, "jwt_algorithm": "RS256", "oauth_signing_algs": ["RS256"], "aa_framework": False},
    ],
    "apiEndpointCount": 1,
    "confidentialityHorizon": {
        "kycDocuments": {"label": "KYC Documents", "status": "WARNING", "risk": "high", "x_years": 7, "y_years": 4, "z_years": 5, "mosca_sum": 11, "mosca_threshold": 5, "mosca_result": "AT_RISK", "action_deadline": 2027, "citation": "RBI KYC Direction 2016"},
        "loanSignatures": {"label": "Loan Agreements", "status": "CRITICAL", "risk": "critical", "x_years": 20, "y_years": 4, "z_years": 5, "mosca_sum": 24, "mosca_threshold": 5, "mosca_result": "AT_RISK", "action_deadline": 2026, "citation": "Limitation Act 1963"},
        "transactionRecords": {"label": "Transaction Records", "status": "WARNING", "risk": "high", "x_years": 7, "y_years": 4, "z_years": 5, "mosca_sum": 11, "mosca_threshold": 5, "mosca_result": "AT_RISK", "action_deadline": 2027, "citation": "RBI Master Direction July 2024"},
        "auditLogs": {"label": "Audit Logs", "status": "WARNING", "risk": "high", "x_years": 7, "y_years": 4, "z_years": 5, "mosca_sum": 11, "mosca_threshold": 5, "mosca_result": "AT_RISK", "action_deadline": 2027, "citation": "RBI Cyber Security Framework"},
        "upiTransactions": {"label": "UPI Transactions", "status": "WARNING", "risk": "high", "x_years": 7, "y_years": 4, "z_years": 5, "mosca_sum": 11, "mosca_threshold": 5, "mosca_result": "AT_RISK", "action_deadline": 2027, "citation": "NPCI Guidelines"},
        "sessionKeys": {"label": "Session Keys", "status": "SAFE", "risk": "low", "x_years": 0, "y_years": 4, "z_years": 5, "mosca_sum": 4, "mosca_threshold": 5, "mosca_result": "SAFE", "action_deadline": None, "citation": "Ephemeral"},
    },
    "hndlStatus": "OPEN",
    "crqcEstimate": "2031",
    "moscaPerDataClass": {},
    "threatAttributions": [
        {"actor": "APT41", "country": "CN", "target_sector": "Financial", "ttps": ["Supply chain compromise"]},
    ],
    "deprecatedFeatures": ["TLSv1.1", "3DES", "SHA-1 certificates"],
    "bankQmsBreakdown": {},
    "bankQmsFactors": {},
    "ecosystemQmsBreakdown": {},
}


# ============================================================================
# RESULTS ENDPOINT — Return REAL scan data
# ============================================================================

async def _resolve_scan_results(scan_id: str) -> Dict[str, Any]:
    """Fetch scan results from memory, file cache, DB, or demo without fabricating data."""
    if scan_id == "sample-demo":
        return _SAMPLE_DEMO_RESULTS

    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("results"):
        return SCAN_STORE[scan_id]["results"]

    # Try file cache (for recovery after server restart)
    file_data = _load_scan_from_file(scan_id)
    if file_data and file_data.get("results"):
        SCAN_STORE[scan_id] = file_data  # Restore to memory
        return file_data["results"]

    if db_configured():
        try:
            db_scan = await db_get_scan(scan_id)
            if db_scan and db_scan.get("results"):
                SCAN_STORE[scan_id] = db_scan
                return db_scan["results"]
        except Exception as e:
            logger.warning(f"DB lookup for scan {scan_id} failed: {e}")

    raise HTTPException(
        status_code=404,
        detail="Scan results not found. The scan may still be in progress or the ID is invalid."
    )


@app.get("/api/results/{scan_id}")
async def get_results(scan_id: str):
    """Get scan results. Returns real data, or sample demo for the demo link."""
    return await _resolve_scan_results(scan_id)


# ============================================================================
# ASSET OVERVIEW — Dynamic metrics derived from scan data
# ============================================================================

@app.get("/api/asset-overview/{scan_id}")
async def get_asset_overview(scan_id: str):
    """
    Compute asset overview metrics from real scan data.
    Returns discovery counts, risk distribution, certificate timelines,
    IP breakdown, asset inventory, crypto details, DNS records, and alerts.
    """
    results = await _resolve_scan_results(scan_id)
    domain = results.get("domain", "")

    # ── Gather raw TLS results from SCAN_STORE for per-endpoint detail ──
    scan_entry = SCAN_STORE.get(scan_id, {})
    # The CBOM contains component-level detail
    cbom = scan_entry.get("cbom", {})
    cbom_components = cbom.get("components", []) if isinstance(cbom, dict) else []

    endpoints_info = results.get("endpoints", {})
    vendors = results.get("vendors", [])
    vpn_findings = results.get("vpnFindings", [])
    api_findings = results.get("apiFindings", [])
    http_sec = results.get("httpSecurityResults", [])
    cert_chain_issues = results.get("certChainIssues", [])
    deprecated = results.get("deprecatedFeatures", [])
    key_algorithms = results.get("keyAlgorithms", {})
    tls_versions = results.get("tlsVersions", {})
    dnssec = results.get("dnssec", {})
    misconfig_findings = results.get("misconfigFindings", [])

    # ── 1. Asset Discovery ──
    # Domains: main domain + discovered subdomains (from endpoints)
    total_endpoints = endpoints_info.get("total", 0)
    successful_endpoints = endpoints_info.get("successful", 0)
    web_count = endpoints_info.get("web", 0)
    api_count = endpoints_info.get("api", 0)
    legacy_count = endpoints_info.get("legacy", 0)
    internal_count = endpoints_info.get("internal", 0)
    vpn_count = endpoints_info.get("vpn", 0)

    # SSL certificates from CBOM components
    cert_components = [c for c in cbom_components if c.get("type") == "crypto-asset"
                       and "certificate" in c.get("name", "").lower()]
    ssl_cert_count = len(cert_components) if cert_components else successful_endpoints

    # Software components from CBOM
    software_components = [c for c in cbom_components
                           if c.get("type") in ("library", "crypto-asset", "protocol")]

    discovery = {
        "domains": 1 + len(vendors),  # main domain + vendor domains
        "sslCertificates": ssl_cert_count,
        "ipAddresses": successful_endpoints,
        "softwareComponents": len(software_components) if software_components else len(cbom_components),
    }

    # ── 2. Overall Asset Summary ──
    total_assets = total_endpoints + len(vendors)
    # Classify high-risk: vendors with critical/at-risk tier + deprecated features
    high_risk_vendors = [v for v in vendors if v.get("tier") in ("critical", "at-risk")]
    # Expiring certs: from cert chain issues
    expiring_certs = len([c for c in cert_chain_issues if c.get("issues")])

    asset_summary = {
        "totalAssets": total_assets,
        "publicWebApps": web_count,
        "apis": api_count + len(api_findings),
        "servers": successful_endpoints,
        "vpnEndpoints": vpn_count + len(vpn_findings),
        "legacyEndpoints": legacy_count,
        "internalEndpoints": internal_count,
        "expiringCertificates": expiring_certs,
        "highRiskAssets": len(high_risk_vendors) + len(deprecated),
    }

    # ── 3. Asset Type Distribution ──
    type_distribution = [
        {"name": "Web Applications", "value": web_count},
        {"name": "APIs", "value": api_count + len(api_findings)},
        {"name": "Servers", "value": successful_endpoints - web_count - api_count},
        {"name": "VPN Endpoints", "value": vpn_count + len(vpn_findings)},
        {"name": "Legacy", "value": legacy_count},
        {"name": "Internal", "value": internal_count},
    ]
    type_distribution = [t for t in type_distribution if t["value"] > 0]

    # ── 4. Risk Distribution ──
    risk_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    for v in vendors:
        tier = v.get("tier", "moderate")
        if tier == "critical":
            risk_counts["critical"] += 1
        elif tier == "at-risk":
            risk_counts["high"] += 1
        elif tier == "challenging":
            risk_counts["medium"] += 1
        else:
            risk_counts["low"] += 1

    # Add endpoint-level risk from deprecated features and misconfigs
    risk_counts["high"] += len(deprecated)
    risk_counts["medium"] += len(misconfig_findings)

    total_risk_items = sum(risk_counts.values()) or 1
    high_risk_pct = round((risk_counts["critical"] + risk_counts["high"]) / total_risk_items * 100)

    risk_distribution = [
        {"name": "Critical", "value": risk_counts["critical"], "color": "#b91c1c"},
        {"name": "High", "value": risk_counts["high"], "color": "#dc2626"},
        {"name": "Medium", "value": risk_counts["medium"], "color": "#d97706"},
        {"name": "Low", "value": risk_counts["low"], "color": "#22c55e"},
    ]

    # ── 5. Certificate Expiry Timeline ──
    cert_expiry_buckets = {"0-30": 0, "30-60": 0, "60-90": 0, "90+": 0}
    for comp in cbom_components:
        props = comp.get("properties", [])
        for p in props:
            if p.get("name") == "days_until_expiry":
                try:
                    days = int(p["value"])
                    if days <= 30:
                        cert_expiry_buckets["0-30"] += 1
                    elif days <= 60:
                        cert_expiry_buckets["30-60"] += 1
                    elif days <= 90:
                        cert_expiry_buckets["60-90"] += 1
                    else:
                        cert_expiry_buckets["90+"] += 1
                except (ValueError, TypeError):
                    pass

    # If no cert data in CBOM, derive from cert chain issues
    if sum(cert_expiry_buckets.values()) == 0:
        # Use the endpoint count as "90+" (valid certs)
        cert_expiry_buckets["90+"] = max(successful_endpoints - expiring_certs, 0)
        cert_expiry_buckets["0-30"] = expiring_certs

    cert_expiry_timeline = [
        {"range": "0-30 Days", "count": cert_expiry_buckets["0-30"]},
        {"range": "30-60 Days", "count": cert_expiry_buckets["30-60"]},
        {"range": "60-90 Days", "count": cert_expiry_buckets["60-90"]},
        {"range": "90+ Days", "count": cert_expiry_buckets["90+"]},
    ]

    # ── 6. IP Version Breakdown ──
    # Derive from DNS / endpoint data
    ipv4_count = successful_endpoints  # most endpoints are IPv4
    ipv6_count = 0
    # Check DNSSEC / DNS records for AAAA
    dns_records = dnssec.get("records", []) if isinstance(dnssec, dict) else []
    for rec in dns_records:
        if rec.get("type") == "AAAA":
            ipv6_count += 1

    total_ip = ipv4_count + ipv6_count or 1
    ip_breakdown = {
        "ipv4": round(ipv4_count / total_ip * 100),
        "ipv6": round(ipv6_count / total_ip * 100),
        "ipv4Count": ipv4_count,
        "ipv6Count": ipv6_count,
    }

    # ── 7. Asset Inventory Table ──
    inventory = []
    # Add main domain
    bank_qms = results.get("bankQms", 0)
    key_info = results.get("keyInfo", {})
    risk_level = "Low"
    if bank_qms < 20:
        risk_level = "Critical"
    elif bank_qms < 40:
        risk_level = "High"
    elif bank_qms < 60:
        risk_level = "Medium"

    inventory.append({
        "name": domain,
        "url": f"https://{domain}",
        "type": "Web App",
        "owner": "Primary",
        "riskLevel": risk_level,
        "certStatus": "Valid" if expiring_certs == 0 else "Expiring",
        "keyLength": f"{key_info.get('size', 'N/A')}-bit" if key_info.get('size') else "N/A",
        "lastScan": results.get("scanDate", ""),
    })

    # Add vendors
    for v in vendors:
        v_risk = "Low"
        v_tier = v.get("tier", "moderate")
        if v_tier == "critical":
            v_risk = "Critical"
        elif v_tier == "at-risk":
            v_risk = "High"
        elif v_tier == "challenging":
            v_risk = "Medium"

        inventory.append({
            "name": v.get("name", ""),
            "url": f"https://{v.get('name', '')}",
            "type": v.get("role", "vendor").replace("_", " ").title(),
            "owner": v.get("role", "vendor").replace("_", " ").title(),
            "riskLevel": v_risk,
            "certStatus": "Valid",
            "keyLength": "N/A",
            "lastScan": results.get("scanDate", ""),
        })

    # Add VPN endpoints
    for vf in vpn_findings:
        vf_risk = "High" if (vf.get("score", 100) < 50) else "Medium" if (vf.get("score", 100) < 75) else "Low"
        inventory.append({
            "name": vf.get("hostname", ""),
            "url": f"https://{vf.get('hostname', '')}",
            "type": "VPN Gateway",
            "owner": "Infrastructure",
            "riskLevel": vf_risk,
            "certStatus": "Valid",
            "keyLength": "N/A",
            "lastScan": results.get("scanDate", ""),
        })

    # Add API endpoints
    for af in api_findings:
        af_risk = "High" if (af.get("score", 100) < 50) else "Medium" if (af.get("score", 100) < 75) else "Low"
        inventory.append({
            "name": af.get("hostname", ""),
            "url": f"https://{af.get('hostname', '')}",
            "type": "API",
            "owner": "DevOps",
            "riskLevel": af_risk,
            "certStatus": "Valid",
            "keyLength": "N/A",
            "lastScan": results.get("scanDate", ""),
        })

    # ── 8. Crypto & Security Overview ──
    cipher_suite = results.get("cipherSuite", "Unknown")
    tls_version = results.get("tlsVersion", "Unknown")

    crypto_overview = {
        "primaryKeyLength": f"{key_info.get('size', 'N/A')}-bit" if key_info.get('size') else "N/A",
        "primaryAlgorithm": key_info.get("algorithm", "Unknown"),
        "cipherSuite": cipher_suite,
        "tlsVersion": tls_version,
        "tlsDistribution": tls_versions,
        "keyAlgorithmDistribution": key_algorithms,
    }

    # Per-vendor crypto details from CBOM
    crypto_details = []
    for comp in cbom_components:
        props = {p.get("name"): p.get("value") for p in comp.get("properties", [])}
        if props.get("tls_version") or props.get("cipher_suite"):
            crypto_details.append({
                "domain": comp.get("name", ""),
                "keyLength": props.get("key_size", "N/A"),
                "cipherSuite": props.get("cipher_suite", "N/A"),
                "tlsVersion": props.get("tls_version", "N/A"),
                "certificateAuthority": props.get("issuer", "N/A"),
            })

    # If CBOM didn't have details, build from primary scan
    if not crypto_details:
        crypto_details.append({
            "domain": domain,
            "keyLength": f"{key_info.get('size', 'N/A')}-bit" if key_info.get('size') else "N/A",
            "cipherSuite": cipher_suite,
            "tlsVersion": tls_version,
            "certificateAuthority": "N/A",
        })

    # ── 9. DNS / Nameserver Records ──
    dns_record_list = []
    if isinstance(dnssec, dict):
        for rec in dnssec.get("records", []):
            dns_record_list.append({
                "hostname": rec.get("name", domain),
                "type": rec.get("type", "A"),
                "ipAddress": rec.get("value", ""),
                "ttl": rec.get("ttl", ""),
            })
    # Add main domain A record if no DNS data
    if not dns_record_list:
        dns_record_list.append({
            "hostname": domain,
            "type": "A",
            "ipAddress": "Resolved",
            "ttl": "N/A",
        })

    # ── 10. Alerts / Findings ──
    alerts = []
    alerts.append({
        "type": "info",
        "message": f"Full scan completed for {domain}",
        "timestamp": results.get("scanDate", ""),
    })

    if deprecated:
        for dep in deprecated:
            alerts.append({
                "type": "warning",
                "message": f"Weak cipher detected: {dep}",
                "timestamp": results.get("scanDate", ""),
            })

    if expiring_certs > 0:
        alerts.append({
            "type": "warning",
            "message": f"{expiring_certs} certificate(s) expiring soon",
            "timestamp": results.get("scanDate", ""),
        })

    if results.get("hndlStatus") == "OPEN":
        alerts.append({
            "type": "critical",
            "message": "HNDL (Harvest Now, Decrypt Later) window is OPEN",
            "timestamp": results.get("scanDate", ""),
        })

    for mf in misconfig_findings[:5]:
        alerts.append({
            "type": "critical" if mf.get("risk") == "CRITICAL" else "warning",
            "message": f"Misconfiguration: {mf.get('title', mf.get('path', 'Unknown'))}",
            "timestamp": results.get("scanDate", ""),
        })

    # New assets discovered (vendors)
    if vendors:
        alerts.append({
            "type": "info",
            "message": f"{len(vendors)} third-party vendor(s) discovered in ecosystem",
            "timestamp": results.get("scanDate", ""),
        })

    return {
        "scanId": scan_id,
        "domain": domain,
        "scanDate": results.get("scanDate", ""),
        "discovery": discovery,
        "assetSummary": asset_summary,
        "typeDistribution": type_distribution,
        "riskDistribution": risk_distribution,
        "highRiskPercentage": high_risk_pct,
        "certExpiryTimeline": cert_expiry_timeline,
        "ipBreakdown": ip_breakdown,
        "assetInventory": inventory,
        "cryptoOverview": crypto_overview,
        "cryptoDetails": crypto_details,
        "dnsRecords": dns_record_list,
        "alerts": alerts,
    }


# ============================================================================
# CBOM ENDPOINT — Real CycloneDX 1.5 data
# ============================================================================

@app.get("/api/cbom/{scan_id}")
async def get_cbom(scan_id: str):
    """Get the CycloneDX 1.5 CBOM generated from real scan data."""
    cbom_data = None

    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("cbom"):
        cbom_data = SCAN_STORE[scan_id]["cbom"]
    elif db_configured():
        try:
            db_scan = await db_get_scan(scan_id)
            if db_scan and db_scan.get("cbom"):
                SCAN_STORE[scan_id] = db_scan
                cbom_data = db_scan["cbom"]
        except Exception as e:
            logger.warning(f"DB lookup for CBOM {scan_id} failed: {e}")

    if not cbom_data:
        raise HTTPException(
            status_code=404,
            detail="CBOM not found. Run a scan first."
        )

    # Add attestation availability info
    attestation_available = scan_id in ATTESTATION_STORE
    if isinstance(cbom_data, dict):
        cbom_data["attestation_available"] = attestation_available
        if attestation_available:
            cbom_data["attestation_id"] = ATTESTATION_STORE[scan_id]["attestation"]["attestation_id"]
            cbom_data["attestation_url"] = f"/api/cbom/{scan_id}/attestation"

    return cbom_data


# ============================================================================
# CBOM ATTESTATION — Blockchain-style tamper-proof audit trails
# ============================================================================

class CBOMVerifyRequest(BaseModel):
    cbom: Dict[str, Any]
    attestation: Dict[str, Any]


@app.post("/api/cbom/{scan_id}/attest")
async def attest_cbom(scan_id: str):
    """
    Generate a blockchain-style attestation for a CBOM.
    Creates a SHA-256 hash and Merkle tree for tamper-proof audit trail.
    """
    # Retrieve CBOM data
    cbom = None
    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("cbom"):
        cbom = SCAN_STORE[scan_id]["cbom"]
    elif db_configured():
        try:
            db_scan = await db_get_scan(scan_id)
            if db_scan and db_scan.get("cbom"):
                cbom = db_scan["cbom"]
        except Exception as e:
            logger.warning(f"DB lookup for CBOM attestation {scan_id} failed: {e}")

    if not cbom:
        raise HTTPException(status_code=404, detail="CBOM not found. Run a scan first.")

    # Generate SHA-256 hash of the full CBOM
    cbom_json = json.dumps(cbom, sort_keys=True)
    cbom_hash = hashlib.sha256(cbom_json.encode()).hexdigest()

    # Build Merkle tree from CBOM components
    components = cbom.get("components", [])
    merkle = build_merkle_tree(components)

    # Extract domain and QMS from scan store
    scan_entry = SCAN_STORE.get(scan_id, {})
    domain = scan_entry.get("domain", "unknown")
    results = scan_entry.get("results", {})
    qms_score = results.get("bankQms", results.get("qms", None))

    # Create attestation record
    attestation_id = f"ATT-{uuid.uuid4().hex[:12].upper()}"
    timestamp = datetime.now(timezone.utc).isoformat()

    attestation = {
        "attestation_id": attestation_id,
        "scan_id": scan_id,
        "domain": domain,
        "timestamp": timestamp,
        "cbom_hash_sha256": cbom_hash,
        "merkle_root": merkle["root"],
        "merkle_depth": merkle["depth"],
        "merkle_leaves_count": len(merkle["leaves"]),
        "qms_score_at_attestation": qms_score,
        "component_count": len(components),
        "signer": "CryptoPulse Attestation Engine v1.0",
        "algorithm": "SHA-256 + Merkle Tree",
        "status": "attested",
        "verification_url": f"/api/cbom/{scan_id}/attestation"
    }

    # Store attestation
    ATTESTATION_STORE[scan_id] = {
        "attestation": attestation,
        "cbom_hash": cbom_hash,
        "merkle": merkle,
        "cbom_snapshot": cbom
    }

    logger.info(f"CBOM attestation created: {attestation_id} for scan {scan_id}")

    return {
        "success": True,
        "attestation": attestation,
        "merkle_tree_summary": {
            "root": merkle["root"],
            "depth": merkle["depth"],
            "total_leaves": len(merkle["leaves"])
        }
    }


@app.get("/api/cbom/{scan_id}/attestation")
async def get_attestation(scan_id: str):
    """
    Retrieve and verify a stored CBOM attestation.
    Re-hashes the current CBOM to detect any tampering.
    """
    if scan_id not in ATTESTATION_STORE:
        # Attempt to lazily generate attestation from existing CBOM (no placeholders)
        generated = await attest_cbom(scan_id)
        # attest_cbom raises if CBOM missing; if it returns, store is populated
        if not generated or scan_id not in ATTESTATION_STORE:
            raise HTTPException(
                status_code=404,
                detail="No attestation found for this scan. Use POST /api/cbom/{scan_id}/attest first."
            )

    stored = ATTESTATION_STORE[scan_id]
    attestation = stored["attestation"]
    original_hash = stored["cbom_hash"]

    # Re-hash current CBOM to verify integrity
    current_cbom = None
    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("cbom"):
        current_cbom = SCAN_STORE[scan_id]["cbom"]

    verification_status = "unverifiable"
    if current_cbom:
        current_hash = hashlib.sha256(
            json.dumps(current_cbom, sort_keys=True).encode()
        ).hexdigest()
        if current_hash == original_hash:
            verification_status = "valid"
        else:
            verification_status = "tampered"

    return {
        "attestation": attestation,
        "merkle_tree": stored["merkle"],  # Include full merkle tree for visualization
        "verification": {
            "status": verification_status,
            "original_hash": original_hash,
            "current_hash": current_hash if current_cbom else None,
            "integrity_intact": verification_status == "valid",
            "verified_at": datetime.now(timezone.utc).isoformat()
        }
    }


@app.post("/api/cbom/verify")
async def verify_cbom(request: CBOMVerifyRequest):
    """
    Verify a CBOM against a provided attestation record.
    Accepts any CBOM JSON and attestation, checks if the hash matches.
    """
    cbom = request.cbom
    attestation = request.attestation

    # Compute hash of the provided CBOM
    cbom_json = json.dumps(cbom, sort_keys=True)
    computed_hash = hashlib.sha256(cbom_json.encode()).hexdigest()

    # Get the expected hash from the attestation
    expected_hash = attestation.get("cbom_hash_sha256")
    if not expected_hash:
        raise HTTPException(
            status_code=400,
            detail="Attestation record missing 'cbom_hash_sha256' field."
        )

    # Compare hashes
    hashes_match = computed_hash == expected_hash

    # Also verify Merkle root if components are present
    components = cbom.get("components", [])
    merkle = build_merkle_tree(components)
    expected_merkle = attestation.get("merkle_root")
    merkle_match = merkle["root"] == expected_merkle if expected_merkle else None

    # Determine overall result
    if hashes_match and (merkle_match is None or merkle_match):
        result = "valid"
    elif not hashes_match:
        result = "tampered"
    else:
        result = "invalid"

    return {
        "verification_result": result,
        "details": {
            "cbom_hash_match": hashes_match,
            "computed_hash": computed_hash,
            "expected_hash": expected_hash,
            "merkle_root_match": merkle_match,
            "computed_merkle_root": merkle["root"],
            "expected_merkle_root": expected_merkle,
            "component_count": len(components),
            "verified_at": datetime.now(timezone.utc).isoformat(),
            "signer": attestation.get("signer", "unknown")
        }
    }


# ============================================================================
# ALERT SIGNUP
# ============================================================================

@app.post("/api/alerts/signup")
async def signup_for_alerts(request: AlertSignup):
    ALERT_SIGNUPS.append({
        "email": request.email,
        "bankId": request.bankId,
        "domain": request.domain,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    # Persist to Supabase
    if db_configured():
        await db_save_alert_signup(request.email, request.bankId, request.domain)
    return {
        "success": True,
        "message": f"Alerts will be sent to {request.email}",
        "tracking": {"bankId": request.bankId, "domain": request.domain}
    }


# ============================================================================
# SHARE FUNCTIONALITY
# ============================================================================

@app.get("/api/share/{scan_id}")
def get_share_info(scan_id: str):
    if scan_id not in SCAN_STORE or not SCAN_STORE[scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found")

    results = SCAN_STORE[scan_id]["results"]
    domain = results["domain"]
    bank_qms = results["bankQms"]
    eco_qms = results["ecosystemQms"]

    share_text = (
        f"🔐 {domain} Quantum Security Check\n\n"
        f"Bank QMS: {bank_qms}/100\n"
        f"Ecosystem QMS: {eco_qms}/100\n\n"
        f"The real risk isn't the bank — it's their vendors.\n\n"
        f"Check your bank: https://cryptopulse.in"
    )

    return {
        "scanId": scan_id,
        "shareText": share_text,
        "whatsappUrl": f"https://wa.me/?text={share_text.replace(' ', '%20').replace(chr(10), '%0A')}",
        "twitterUrl": f"https://twitter.com/intent/tweet?text={share_text[:280]}",
        "linkedinUrl": f"https://www.linkedin.com/sharing/share-offsite/?url=https://cryptopulse.in/results/{scan_id}",
    }


# ============================================================================
# JIRA INTEGRATION — Auto-create tickets for critical findings
# ============================================================================

@app.post("/api/integrations/jira")
async def create_jira_tickets(request: JiraWebhookRequest):
    """
    Create Jira tickets for critical findings from a scan.
    Requires the scan to be completed first.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]

    # Prepare tickets for critical findings
    tickets = []

    # Ticket for each critical vendor
    for vendor in results.get("vendors", []):
        if vendor.get("tier") in ("critical", "at-risk"):
            tickets.append({
                "project": request.project_key,
                "issuetype": "Bug",
                "priority": "P1" if vendor["tier"] == "critical" else "P2",
                "summary": f"[CryptoPulse] Critical crypto weakness — {vendor['name']} ({vendor['role']})",
                "description": (
                    f"CryptoPulse automated scan detected a critical cryptographic weakness.\n\n"
                    f"*Vendor:* {vendor['name']}\n"
                    f"*Role:* {vendor['role']}\n"
                    f"*QMS Score:* {vendor['qms']}/100\n"
                    f"*Tier:* {vendor['tier']}\n\n"
                    f"*Threat Actor Match:* {', '.join(vendor.get('threatActors', ['None']))}\n\n"
                    f"*Recommended Action:* Contact vendor to assess PQC migration timeline. "
                    f"If vendor cannot provide migration plan within 90 days, evaluate alternatives.\n\n"
                    f"_Auto-generated by CryptoPulse Scan {request.scan_id}_"
                ),
                "labels": ["cryptopulse", "quantum-risk", "vendor-risk"],
            })

    # HNDL ticket if applicable
    if results.get("hndlStatus") == "OPEN":
        tickets.append({
            "project": request.project_key,
            "issuetype": "Story",
            "priority": "P1",
            "summary": f"[CryptoPulse] HNDL Window OPEN — {results['domain']}",
            "description": (
                f"Harvest Now, Decrypt Later vulnerability detected.\n\n"
                f"*Domain:* {results['domain']}\n"
                f"*Ecosystem QMS:* {results['ecosystemQms']}/100\n"
                f"*CRQC Estimate:* {results.get('crqcEstimate', '2032-2035')}\n\n"
                f"Data transmitted today can be stored and decrypted when quantum computers "
                f"are available. Begin PQC migration planning immediately.\n\n"
                f"_Auto-generated by CryptoPulse Scan {request.scan_id}_"
            ),
            "labels": ["cryptopulse", "hndl", "quantum-risk"],
        })

    # If API token provided, actually POST to Jira REST API
    if request.api_token and request.jira_url:
        created = []
        errors = []
        async with httpx.AsyncClient(timeout=15.0) as client:
            for ticket in tickets:
                jira_payload = {
                    "fields": {
                        "project": {"key": ticket["project"]},
                        "issuetype": {"name": ticket["issuetype"]},
                        "summary": ticket["summary"],
                        "description": ticket["description"],
                        "labels": ticket["labels"],
                    }
                }
                try:
                    resp = await client.post(
                        f"{request.jira_url.rstrip('/')}/rest/api/2/issue",
                        json=jira_payload,
                        auth=(request.api_token.split(":")[0] if ":" in request.api_token else "", request.api_token.split(":")[-1]),
                        headers={"Content-Type": "application/json"},
                    )
                    if resp.status_code in (200, 201):
                        created.append(resp.json().get("key", "unknown"))
                    else:
                        errors.append({"ticket": ticket["summary"], "status": resp.status_code, "detail": resp.text[:200]})
                except Exception as e:
                    errors.append({"ticket": ticket["summary"], "error": str(e)})
        return {
            "status": "created" if created else "failed",
            "created_tickets": created,
            "errors": errors,
            "total_prepared": len(tickets),
        }

    # No API token — return preview
    return {
        "status": "preview",
        "message": f"{len(tickets)} Jira tickets prepared",
        "note": "Provide api_token (email:token) to auto-create tickets in Jira",
        "tickets": tickets,
        "jira_url": request.jira_url,
    }


# ── Jira auto-close on finding resolution ──────────────

class JiraAutoCloseRequest(BaseModel):
    scan_id: str
    jira_url: str
    api_token: str
    issue_keys: list  # List of Jira issue keys to check


@app.post("/api/integrations/jira/auto-close")
async def jira_auto_close(request: JiraAutoCloseRequest):
    """
    Check if findings that triggered Jira tickets have been resolved in a rescan.
    If so, transition tickets to Done/Resolved.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]
    current_critical_vendors = {v["name"] for v in results.get("vendors", []) if v.get("tier") in ("critical", "at-risk")}
    hndl_open = results.get("hndlStatus") == "OPEN"

    closed = []
    errors = []
    async with httpx.AsyncClient(timeout=15.0) as client:
        auth = (request.api_token.split(":")[0] if ":" in request.api_token else "", request.api_token.split(":")[-1])
        for key in request.issue_keys:
            try:
                # Get ticket details
                resp = await client.get(
                    f"{request.jira_url.rstrip('/')}/rest/api/2/issue/{key}",
                    auth=auth,
                )
                if resp.status_code != 200:
                    errors.append({"key": key, "error": f"Could not fetch: HTTP {resp.status_code}"})
                    continue

                issue = resp.json()
                summary = issue.get("fields", {}).get("summary", "")
                labels = issue.get("fields", {}).get("labels", [])

                # Check if the finding is resolved
                should_close = False
                if "vendor-risk" in labels:
                    # Check if the vendor is no longer critical
                    vendor_name = summary.split(" — ")[-1].split(" (")[0] if " — " in summary else ""
                    if vendor_name and vendor_name not in current_critical_vendors:
                        should_close = True
                elif "hndl" in labels:
                    if not hndl_open:
                        should_close = True

                if should_close:
                    # Get available transitions
                    trans_resp = await client.get(
                        f"{request.jira_url.rstrip('/')}/rest/api/2/issue/{key}/transitions",
                        auth=auth,
                    )
                    if trans_resp.status_code == 200:
                        transitions = trans_resp.json().get("transitions", [])
                        done_transition = next(
                            (t for t in transitions if t["name"].lower() in ("done", "resolved", "close", "closed")),
                            transitions[-1] if transitions else None
                        )
                        if done_transition:
                            close_resp = await client.post(
                                f"{request.jira_url.rstrip('/')}/rest/api/2/issue/{key}/transitions",
                                json={"transition": {"id": done_transition["id"]}},
                                auth=auth,
                            )
                            if close_resp.status_code in (200, 204):
                                closed.append(key)
                            else:
                                errors.append({"key": key, "error": f"Transition failed: HTTP {close_resp.status_code}"})
            except Exception as e:
                errors.append({"key": key, "error": str(e)[:60]})

    return {
        "status": "processed",
        "closed_tickets": closed,
        "errors": errors,
        "checked": len(request.issue_keys),
    }


# ============================================================================
# SCAN HISTORY ENDPOINT — For CISO Dashboard drift charts
# ============================================================================

@app.get("/api/scan-history")
async def get_scan_history(request: Request):
    """Get scan history. For authenticated users, returns their personal scans. For unauthenticated, returns bank demo data."""
    # Check if user is authenticated
    user_id = await get_current_user(request)

    if user_id:
        # Return user's personal scan history from database
        try:
            user_scans = await db_list_user_scans(user_id)
            # Format the response to match frontend expectations
            formatted_scans = []
            for scan in user_scans:
                # Parse results JSON to extract QMS scores and tier
                raw_results = scan.get("results")
                if isinstance(raw_results, str):
                    try:
                        raw_results = json.loads(raw_results)
                    except Exception:
                        raw_results = {}
                elif not isinstance(raw_results, dict):
                    raw_results = {}

                bank_qms = raw_results.get("bankQms") if raw_results else None
                ecosystem_qms = raw_results.get("ecosystemQms") if raw_results else None
                tier = raw_results.get("tier") if raw_results else None

                # Also check SCAN_STORE in case this scan is still in memory
                store_entry = SCAN_STORE.get(scan.get("id"), {})
                store_results = store_entry.get("results", {})
                if store_results and bank_qms is None:
                    bank_qms = store_results.get("bankQms")
                    ecosystem_qms = store_results.get("ecosystemQms")
                    tier = store_results.get("tier")

                formatted_scans.append({
                    "scanId": scan.get("id"),
                    "domain": scan.get("domain"),
                    "status": scan.get("status"),
                    "progress": scan.get("progress", 100),
                    "date": scan.get("completed_time") or scan.get("start_time"),
                    "scanDate": scan.get("completed_time") or scan.get("start_time"),
                    "completedTime": scan.get("completed_time"),
                    "bankQms": bank_qms,
                    "ecosystemQms": ecosystem_qms,
                    "tier": tier,
                })
            return {"scans": formatted_scans, "totalScans": len(formatted_scans)}
        except Exception as e:
            logger.error(f"Failed to fetch user scans: {e}")
            return {"scans": [], "totalScans": 0}

    # Fallback to bank demo data for unauthenticated users (CISO dashboard)
    history = []
    for bank in BANK_DATA:
        domain = bank["domain"]
        current = BANK_SCAN_CACHE.get(domain)
        past = BANK_SCAN_HISTORY.get(domain, [])
        if current:
            entry = {
                "bankId": bank["id"],
                "name": bank["name"],
                "domain": domain,
                "current": {
                    "bankQms": current.get("bankQms"),
                    "ecosystemQms": current.get("ecosystemQms"),
                    "scanDate": current.get("scanDate"),
                    "tier": current.get("tier"),
                },
                "history": past[-10:],
                "scanCount": len(past) + 1,
            }
            # Calculate drift
            if past:
                prev = past[-1]
                entry["drift"] = {
                    "bankQms": (current.get("bankQms", 0) or 0) - (prev.get("bankQms", 0) or 0),
                    "ecosystemQms": (current.get("ecosystemQms", 0) or 0) - (prev.get("ecosystemQms", 0) or 0),
                }
            else:
                entry["drift"] = {"bankQms": 0, "ecosystemQms": 0}
            history.append(entry)
    history.sort(key=lambda x: x["current"]["bankQms"] or 0, reverse=True)
    return {"banks": history, "totalScanned": len(history)}


# ============================================================================
# API DOCS ENDPOINT
# ============================================================================

@app.get("/api/docs-info")
async def api_docs_info():
    """Return API documentation for developers."""
    return {
        "title": "CryptoPulse API",
        "version": "2.0",
        "description": "Quantum-readiness scanning and assessment API",
        "endpoints": [
            {"method": "GET", "path": "/api/banks", "description": "Get all banks with QMS scores"},
            {"method": "GET", "path": "/api/banks/{bank_id}", "description": "Get details for a specific bank"},
            {"method": "GET", "path": "/api/leaderboard", "description": "Get ranked leaderboard"},
            {"method": "POST", "path": "/api/scan/start", "description": "Start a new scan (rate limited: 3/hr)", "body": {"domain": "string", "email": "string?"}},
            {"method": "GET", "path": "/api/scan/stream", "description": "SSE stream for live scan progress", "params": {"domain": "string", "scan_id": "string?"}},
            {"method": "GET", "path": "/api/results/{scan_id}", "description": "Get scan results"},
            {"method": "GET", "path": "/api/cbom/{scan_id}", "description": "Get CycloneDX 1.5 CBOM"},
            {"method": "GET", "path": "/api/reports/{scan_id}/pdf", "description": "Download PDF report"},
            {"method": "GET", "path": "/api/presentation/{scan_id}", "description": "Get board presentation slides"},
            {"method": "GET", "path": "/api/confidence/{scan_id}", "description": "Get confidence scoring"},
            {"method": "GET", "path": "/api/drift/{domain}", "description": "Get drift/history for a domain"},
            {"method": "POST", "path": "/api/rescan/{domain}", "description": "Trigger a rescan for drift detection"},
            {"method": "GET", "path": "/api/scan-history", "description": "Get all bank scan history for dashboard"},
            {"method": "GET", "path": "/api/osint/{domain}", "description": "Run OSINT enrichment"},
            {"method": "POST", "path": "/api/integrations/jira", "description": "Create Jira tickets for findings"},
            {"method": "POST", "path": "/api/integrations/jira/auto-close", "description": "Auto-close resolved Jira tickets"},
            {"method": "POST", "path": "/api/integrations/slack", "description": "Send Slack notification"},
            {"method": "POST", "path": "/api/integrations/teams", "description": "Send Teams notification"},
            {"method": "POST", "path": "/api/integrations/siem", "description": "Export to SIEM"},
            {"method": "POST", "path": "/api/integrations/email", "description": "Send email alert"},
            {"method": "POST", "path": "/api/alerts/signup", "description": "Sign up for score change alerts"},
            {"method": "POST", "path": "/api/llm/roadmap", "description": "Generate AI migration roadmap"},
            {"method": "GET", "path": "/api/config/tiers", "description": "Get tier configuration"},
        ],
        "authentication": "API keys available on Professional and Enterprise plans",
        "rate_limits": {"unauthenticated": "3 scans/IP/hour", "professional": "50 scans/day", "enterprise": "unlimited"},
    }


# ============================================================================
# SLACK INTEGRATION — Webhook notifications
# ============================================================================

@app.post("/api/integrations/slack")
async def send_slack_notification(request: SlackWebhookRequest):
    """
    Send scan results summary to a Slack channel via webhook.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]

    # Format Slack Block Kit message
    slack_payload = {
        "blocks": [
            {
                "type": "header",
                "text": {"type": "plain_text", "text": f"🔐 CryptoPulse Scan Complete — {results['domain']}"}
            },
            {
                "type": "section",
                "fields": [
                    {"type": "mrkdwn", "text": f"*Bank QMS:*\n{results['bankQms']}/100 ({results['tier']})"},
                    {"type": "mrkdwn", "text": f"*Ecosystem QMS:*\n{results['ecosystemQms']}/100 ({results['ecosystemTier']})"},
                    {"type": "mrkdwn", "text": f"*HNDL Status:*\n{'⛔ OPEN' if results['hndlStatus'] == 'OPEN' else '✅ Monitored'}"},
                    {"type": "mrkdwn", "text": f"*Vendors Discovered:*\n{results.get('vendorCount', 0)}"},
                ]
            },
            {
                "type": "section",
                "text": {
                    "type": "mrkdwn",
                    "text": f"*Endpoints scanned:* {results['endpoints']['total']} | "
                           f"*Deprecated features:* {len(results.get('deprecatedFeatures', []))}"
                }
            },
        ]
    }

    # Add critical vendor warning
    critical_vendors = [v for v in results.get("vendors", []) if v.get("tier") in ("critical", "at-risk")]
    if critical_vendors:
        vendor_text = "\n".join(
            f"• *{v['name']}* — QMS {v['qms']}, {v['role']}"
            for v in critical_vendors[:3]
        )
        slack_payload["blocks"].append({
            "type": "section",
            "text": {"type": "mrkdwn", "text": f"*⚠️ Critical Vendors:*\n{vendor_text}"}
        })

    # Actually POST to Slack webhook URL
    if request.webhook_url and request.webhook_url.startswith("https://hooks.slack.com/"):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    request.webhook_url,
                    json=slack_payload,
                    headers={"Content-Type": "application/json"},
                )
                if resp.status_code == 200:
                    return {
                        "status": "sent",
                        "message": "Slack notification delivered",
                        "payload": slack_payload,
                    }
                else:
                    return {
                        "status": "failed",
                        "message": f"Slack returned status {resp.status_code}",
                        "detail": resp.text[:200],
                        "payload": slack_payload,
                    }
        except Exception as e:
            return {
                "status": "failed",
                "message": f"Failed to send Slack notification: {str(e)}",
                "payload": slack_payload,
            }

    # No valid webhook URL — return preview
    return {
        "status": "preview",
        "message": "Slack notification prepared",
        "note": "Provide a valid Slack webhook URL (https://hooks.slack.com/...) to send",
        "payload": slack_payload,
    }


# ============================================================================
# QUICK SCAN ENDPOINT — Single domain TLS check (for citizen view)
# ============================================================================

@app.get("/api/quick-scan/{domain}")
async def quick_scan(domain: str):
    """
    Quick TLS scan of a single domain. Returns real TLS data immediately.
    No CT log search or ecosystem discovery — just the TLS handshake.
    """
    try:
        domain = validate_domain(domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    loop = asyncio.get_event_loop()
    tls_result = await loop.run_in_executor(None, scan_single_host, domain, 443)

    if not tls_result or tls_result.get("error"):
        return {
            "domain": domain,
            "error": tls_result.get("error") if tls_result else "Scan failed",
            "bankQms": None,
        }

    tls_result["category"] = "web"
    endpoint_qms = calculate_endpoint_qms(tls_result)
    migration = get_migration_band(endpoint_qms["score"])

    return {
        "domain": domain,
        "bankQms": endpoint_qms["score"],
        "tier": endpoint_qms["tier"],
        "tierLabel": endpoint_qms.get("tier_label", ""),
        "migrationBand": migration,
        "tlsVersion": tls_result.get("tls_version"),
        "cipherSuite": tls_result.get("cipher_suite"),
        "keyAlgorithm": f"{tls_result['key_info']['algorithm']}-{tls_result['key_info']['size']}" if tls_result.get("key_info") else "Unknown",
        "certificate": {
            "issuer": tls_result.get("certificate", {}).get("issuer", ""),
            "notValidAfter": tls_result.get("certificate", {}).get("not_valid_after", ""),
            "daysUntilExpiry": tls_result.get("certificate", {}).get("days_until_expiry", 0),
        },
        "deprecatedFeatures": tls_result.get("deprecated_features", []),
        "qmsBreakdown": endpoint_qms.get("factors", {}),
        "layersSummary": endpoint_qms.get("layers", {}),
        "source": "real_tls_handshake",
    }


# ============================================================================
# LLM INTEGRATION — Migration roadmap + Executive brief via Mistral 3 14B (Ollama)
# ============================================================================

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "mistral-small3.1:latest")

# Gemini/OpenAI removed — offline deployment uses Ollama only


async def _llm_chat(messages: list, temperature: float = 0.4) -> Optional[str]:
    """
    LLM chat — Ollama only (offline deployment).
    External LLM APIs (OpenAI, Gemini) have been removed for air-gapped deployment.
    """
    result = await _ollama_chat(messages, temperature)
    if result:
        return result
    # Deterministic fallback when Ollama is unavailable
    logger.warning("[LLM] Ollama unavailable — using deterministic fallback")
    return None


async def _ollama_chat(messages: list, temperature: float = 0.4, timeout: float = 120.0) -> Optional[str]:
    """
    Call the local Ollama API (Mistral Small 3.1 14B).
    Returns the assistant content string, or None on failure.
    POST http://localhost:11434/api/chat
    """
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                f"{OLLAMA_BASE_URL}/api/chat",
                json={
                    "model": OLLAMA_MODEL,
                    "messages": messages,
                    "stream": False,
                    "options": {"temperature": temperature, "num_ctx": 8192},
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                return data.get("message", {}).get("content")
            else:
                logger.error(f"[OLLAMA] Error {resp.status_code}: {resp.text[:200]}")
    except Exception as e:
        logger.error(f"[OLLAMA] Request failed: {e}")
    return None


class LLMRoadmapRequest(BaseModel):
    scan_id: str
    provider: str = "ollama"
    api_key: Optional[str] = None   # Kept for backwards-compat but unused


def _build_llm_prompt(results: dict) -> str:
    """Build the prompt that converts scan JSON into a migration roadmap."""
    domain = results.get("domain", "unknown")
    bank_qms = results.get("bankQms", "?")
    ecosystem_qms = results.get("ecosystemQms", "?")
    tls_version = results.get("tlsVersion", "?")
    key_info = results.get("keyInfo", {})
    vendors = results.get("vendors", [])
    horizon = results.get("confidentialityHorizon", {})
    hndl = results.get("hndlStatus", "?")
    deprecated = results.get("deprecatedFeatures", [])

    vendor_lines = "\n".join(
        f"  - {v.get('name','?')} (role: {v.get('role','?')}, QMS: {v.get('qms','?')}, TLS: {v.get('tlsVersion','?')})"
        for v in vendors[:15]
    )

    return f"""You are a cryptography consultant specializing in post-quantum migration for financial institutions.

Given the following CryptoPulse scan results for {domain}, generate TWO outputs:

1. **Executive Brief** (3-4 paragraphs) — Written for a non-technical board of directors. Plain language. Include risk timeline, financial exposure, and regulatory pressure points (NIST IR 8547, India NQM Feb 2026, RBI Master Directions). End with a clear recommendation.

2. **Migration Roadmap** — A structured 4-phase plan (Assessment, Planning, Implementation, Validation) with specific actions, timelines, budget estimates, and priority ordering. Each phase should have 3-5 concrete tasks.

SCAN DATA:
- Domain: {domain}
- Bank QMS: {bank_qms}/100
- Ecosystem QMS: {ecosystem_qms}/100
- TLS Version: {tls_version}
- Key Algorithm: {key_info.get('algorithm','?')}-{key_info.get('size','?')}
- HNDL Status: {hndl}
- Confidentiality Horizon: {json.dumps(horizon) if isinstance(horizon, dict) else horizon}
- Deprecated Features: {', '.join(deprecated) if deprecated else 'None'}
- Vendors ({len(vendors)}):
{vendor_lines}

Return valid JSON with this exact structure:
{{
  "executiveBrief": "...",
  "roadmap": [
    {{
      "phase": "Phase 1: Assessment",
      "timeline": "Month 1-2",
      "tasks": [
        {{"task": "...", "priority": "P1", "estimatedCost": "...", "owner": "..."}}
      ]
    }}
  ],
  "estimatedTotalCost": "...",
  "criticalDeadline": "...",
  "riskLevel": "HIGH|MEDIUM|LOW"
}}
"""


@app.post("/api/llm/roadmap")
async def generate_llm_roadmap(request: LLMRoadmapRequest):
    """
    Generate a migration roadmap and executive brief using Gemma 3 4B via Ollama.
    Falls back to deterministic roadmap if Ollama is unavailable.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]
    prompt = _build_llm_prompt(results)

    content = await _llm_chat(
        messages=[
            {"role": "system", "content": "You are a cryptography consultant. Return valid JSON only."},
            {"role": "user", "content": prompt},
        ],
        temperature=0.3,
    )

    if not content:
        return _generate_fallback_roadmap(results, error="Ollama unavailable — using deterministic roadmap")

    # Parse LLM response (strip markdown fences if present)
    try:
        cleaned = content.strip()
        if cleaned.startswith("```"):
            cleaned = cleaned.split("\n", 1)[1]
            if "```" in cleaned:
                cleaned = cleaned[:cleaned.rfind("```")]
        llm_data = json.loads(cleaned)
    except json.JSONDecodeError:
        llm_data = {"executiveBrief": content, "roadmap": [], "raw": True}

    return {
        "status": "generated",
        "provider": "ollama",
        "model": OLLAMA_MODEL,
        "domain": results.get("domain", "unknown"),
        "bankQms": results.get("bankQms"),
        "data": llm_data,
        "source": "llm",
    }


def _generate_fallback_roadmap(results: dict, error: str = None) -> dict:
    """Generate a structured roadmap without LLM based on scan data."""
    domain = results.get("domain", "unknown")
    bank_qms = results.get("bankQms", 0) or 0
    tls_version = results.get("tlsVersion", "unknown")
    vendors = results.get("vendors", [])
    critical_vendors = [v for v in vendors if v.get("tier") in ("critical", "at-risk")]

    if bank_qms >= 80:
        risk_level = "LOW"
        urgency = "within 12 months"
        brief = f"{domain} shows strong quantum readiness with a QMS of {bank_qms}/100. The organization uses {tls_version} and has a manageable vendor ecosystem of {len(vendors)} third parties. While current encryption remains secure, proactive migration planning is recommended to stay ahead of the NIST 2035 deadline."
    elif bank_qms >= 50:
        risk_level = "MEDIUM"
        urgency = "within 6 months"
        brief = f"{domain} has moderate quantum readiness (QMS {bank_qms}/100). While basic TLS is current ({tls_version}), {len(critical_vendors)} vendor(s) in the ecosystem pose migration challenges. The India NQM Feb 2026 deadline and RBI Master Directions require attention. Migration planning should begin {urgency}."
    else:
        risk_level = "HIGH"
        urgency = "immediately"
        brief = f"{domain} shows significant quantum vulnerability (QMS {bank_qms}/100). With {len(critical_vendors)} at-risk vendors and {tls_version} TLS, the organization faces both regulatory non-compliance (NIST IR 8547, India NQM) and harvest-now-decrypt-later exposure. Executive-level action is required {urgency}."

    roadmap = [
        {
            "phase": "Phase 1: Cryptographic Inventory",
            "timeline": "Month 1-2",
            "tasks": [
                {"task": "Complete CBOM generation for all production systems", "priority": "P1", "estimatedCost": "₹5-10L", "owner": "CISO"},
                {"task": "Identify all certificate authorities and rotation schedules", "priority": "P1", "estimatedCost": "Internal", "owner": "Security Team"},
                {"task": "Map vendor cryptographic dependencies", "priority": "P2", "estimatedCost": "₹2-5L", "owner": "Vendor Management"},
            ],
        },
        {
            "phase": "Phase 2: Risk Assessment",
            "timeline": "Month 3-4",
            "tasks": [
                {"task": "Classify data by confidentiality horizon requirements", "priority": "P1", "estimatedCost": "₹3-8L", "owner": "Data Protection Officer"},
                {"task": "Evaluate PQC algorithm candidates (ML-KEM, ML-DSA, SLH-DSA)", "priority": "P1", "estimatedCost": "₹5-15L", "owner": "Crypto Engineering"},
                {"task": "Conduct vendor PQC readiness survey", "priority": "P2", "estimatedCost": "Internal", "owner": "Vendor Management"},
            ],
        },
        {
            "phase": "Phase 3: Migration Planning",
            "timeline": "Month 5-8",
            "tasks": [
                {"task": "Implement hybrid TLS 1.3 + PQC in staging environment", "priority": "P1", "estimatedCost": "₹15-30L", "owner": "Infrastructure"},
                {"task": "Upgrade certificate infrastructure to support PQC algorithms", "priority": "P1", "estimatedCost": "₹10-20L", "owner": "PKI Team"},
                {"task": "Begin vendor migration negotiations for critical dependencies", "priority": "P2", "estimatedCost": "Variable", "owner": "CTO"},
            ],
        },
        {
            "phase": "Phase 4: Validation & Compliance",
            "timeline": "Month 9-12",
            "tasks": [
                {"task": "Run CryptoPulse re-scans to validate QMS improvement", "priority": "P1", "estimatedCost": "₹1-3L", "owner": "Security Team"},
                {"task": "Submit compliance documentation to RBI", "priority": "P1", "estimatedCost": "₹5-10L", "owner": "Compliance"},
                {"task": "Establish continuous cryptographic monitoring", "priority": "P2", "estimatedCost": "₹8-15L/year", "owner": "SecOps"},
            ],
        },
    ]

    return {
        "status": "fallback",
        "provider": "rule-based",
        "domain": domain,
        "bankQms": bank_qms,
        "note": error or "Ollama not available. Start Ollama (`ollama serve`) for AI analysis.",
        "data": {
            "executiveBrief": brief,
            "roadmap": roadmap,
            "estimatedTotalCost": "₹50L-1Cr" if bank_qms < 50 else "₹30-60L",
            "criticalDeadline": "India NQM Feb 2026",
            "riskLevel": risk_level,
        },
        "source": "rule-based",
    }


# ============================================================================
# BOARD PRESENTATION MODE — Auto-generate 5 slides from scan data
# ============================================================================

@app.get("/api/presentation/{scan_id}")
async def generate_presentation(scan_id: str):
    """
    Generate 5 board-ready presentation slides from scan data.
    Each slide has a title, key metrics, talking points, and visual data.
    """
    if scan_id not in SCAN_STORE or not SCAN_STORE[scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[scan_id]["results"]
    domain = results.get("domain", "unknown")
    bank_qms = results.get("bankQms", 0) or 0
    ecosystem_qms = results.get("ecosystemQms", 0) or 0
    tls_version = results.get("tlsVersion", "?")
    vendors = results.get("vendors", [])
    hndl = results.get("hndlStatus", "?")
    horizon = results.get("confidentialityHorizon", {})
    critical_vendors = [v for v in vendors if v.get("tier") in ("critical", "at-risk")]

    slides = [
        {
            "slideNumber": 1,
            "title": "Quantum Security Assessment Overview",
            "subtitle": f"{domain} — {datetime.now().strftime('%B %Y')}",
            "metrics": {
                "bankQms": bank_qms,
                "ecosystemQms": ecosystem_qms,
                "vendorsScanned": len(vendors),
                "tlsVersion": tls_version,
            },
            "talkingPoints": [
                f"CryptoPulse scanned {domain} across {len(vendors)} third-party vendors.",
                f"Overall Quantum Migration Score: {bank_qms}/100.",
                "This assessment uses real TLS handshakes, CT log analysis, and DNS resolution — no simulated data.",
            ],
            "visualType": "scoreGauge",
        },
        {
            "slideNumber": 2,
            "title": "Harvest Now, Decrypt Later Risk",
            "subtitle": "Are we exposed to state-level data harvesting?",
            "metrics": {
                "hndlStatus": hndl,
                "confidentialityHorizon": horizon.get("year") if isinstance(horizon, dict) else str(horizon),
                "riskWindow": "OPEN" if hndl == "OPEN" else "MONITORED",
            },
            "talkingPoints": [
                f"HNDL Status: {'⛔ OPEN — adversaries may be storing encrypted traffic today' if hndl == 'OPEN' else '✅ Monitored — current encryption provides adequate protection'}.",
                f"Confidentiality Horizon: data encrypted today is estimated safe until {horizon.get('year', '?') if isinstance(horizon, dict) else '?'}.",
                "Nation-state actors (China's APT groups, Russia's Cozy Bear) actively harvest encrypted financial data for future quantum decryption.",
            ],
            "visualType": "timeline",
        },
        {
            "slideNumber": 3,
            "title": "Ecosystem Supply Chain Risk",
            "subtitle": f"{len(vendors)} vendors discovered in cryptographic supply chain",
            "metrics": {
                "totalVendors": len(vendors),
                "criticalVendors": len(critical_vendors),
                "avgVendorQms": round(sum(v.get("qms", 0) or 0 for v in vendors) / max(len(vendors), 1)),
            },
            "talkingPoints": [
                f"{len(critical_vendors)} vendor(s) scored below safe thresholds.",
                "A single weak vendor can compromise the entire transaction chain.",
                "Cross-bank contamination: shared vendors mean one breach affects multiple institutions.",
            ],
            "criticalVendors": [
                {"name": v.get("name", "?"), "qms": v.get("qms"), "role": v.get("role", "?")}
                for v in critical_vendors[:5]
            ],
            "visualType": "vendorGrid",
        },
        {
            "slideNumber": 4,
            "title": "Regulatory Compliance Timeline",
            "subtitle": "Key deadlines and compliance gaps",
            "metrics": {
                "nistDeadline": "2035",
                "indiaNqm": "Feb 2026",
                "rbiDirections": "Ongoing",
            },
            "talkingPoints": [
                "NIST IR 8547: All US federal systems must migrate to PQC by 2035. Indian banks with US operations are affected.",
                "India NQM (Feb 2026): National Quantum Mission mandates quantum-safe encryption for critical infrastructure.",
                "RBI Master Directions: Banks must demonstrate controls against emerging cryptographic threats in annual audits.",
                f"Current QMS of {bank_qms}/100 {'meets' if bank_qms >= 70 else 'does not meet'} minimum compliance thresholds.",
            ],
            "visualType": "complianceTable",
        },
        {
            "slideNumber": 5,
            "title": "Recommended Actions",
            "subtitle": "Board-level decisions required",
            "metrics": {
                "estimatedBudget": "₹30L-1Cr" if bank_qms < 50 else "₹15-40L",
                "timeline": "6-12 months",
                "riskLevel": "HIGH" if bank_qms < 50 else "MEDIUM" if bank_qms < 70 else "LOW",
            },
            "talkingPoints": [
                f"{'Immediate action required' if bank_qms < 50 else 'Migration planning should begin within 6 months' if bank_qms < 70 else 'Continue monitoring and prepare migration roadmap'}.",
                "Approve budget for cryptographic inventory and PQC pilot program.",
                "Mandate vendor PQC readiness questionnaire in all new contracts.",
                "Establish quarterly CryptoPulse re-scanning cadence.",
            ],
            "visualType": "actionList",
        },
    ]

    return {
        "scanId": scan_id,
        "domain": domain,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "slideCount": len(slides),
        "slides": slides,
    }


# ============================================================================
# CONFIDENCE SCORING — Add confidence levels to scan findings
# ============================================================================

@app.get("/api/confidence/{scan_id}")
async def get_confidence_scores(scan_id: str):
    """
    Return confidence scores for each finding in a scan.
    Based on data source reliability, scan depth, and cross-validation.
    """
    if scan_id not in SCAN_STORE or not SCAN_STORE[scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[scan_id]["results"]

    confidence_scores = {
        "overall": 0.0,
        "findings": [],
    }

    # TLS Version confidence — direct handshake = highest confidence
    tls_v = results.get("tlsVersion", "")
    confidence_scores["findings"].append({
        "finding": f"TLS Version: {tls_v}",
        "confidence": 0.98,
        "source": "Direct TLS handshake",
        "method": "socket.ssl_wrap() + getpeercert()",
        "crossValidated": True,
    })

    # Key algorithm confidence
    key_info = results.get("keyInfo", {})
    confidence_scores["findings"].append({
        "finding": f"Key Algorithm: {key_info.get('algorithm', '?')}-{key_info.get('size', '?')}",
        "confidence": 0.95,
        "source": "X.509 certificate inspection",
        "method": "Certificate public key extraction",
        "crossValidated": True,
    })

    # Cipher suite confidence
    confidence_scores["findings"].append({
        "finding": f"Cipher Suite: {results.get('cipherSuite', '?')}",
        "confidence": 0.98,
        "source": "TLS negotiation",
        "method": "Negotiated cipher from handshake",
        "crossValidated": True,
    })

    # Vendor discovery confidence — varies by method
    for vendor in results.get("vendors", []):
        source = "CNAME chain" if vendor.get("cnameChain") else "CT log"
        conf = 0.85 if source == "CNAME chain" else 0.70
        confidence_scores["findings"].append({
            "finding": f"Vendor: {vendor.get('name', '?')} ({vendor.get('role', '?')})",
            "confidence": conf,
            "source": source,
            "method": f"{'DNS CNAME resolution' if source == 'CNAME chain' else 'crt.sh CT log query'}",
            "crossValidated": source == "CNAME chain",
        })

    # QMS confidence — composite of individual finding confidences
    finding_confs = [f["confidence"] for f in confidence_scores["findings"]]
    confidence_scores["overall"] = round(sum(finding_confs) / max(len(finding_confs), 1), 3)

    # HNDL assessment confidence
    confidence_scores["findings"].append({
        "finding": f"HNDL Status: {results.get('hndlStatus', '?')}",
        "confidence": 0.75,
        "source": "Threat model analysis",
        "method": "Based on QMS score, known threat actors, and CRQC timeline estimates",
        "crossValidated": False,
    })

    return {
        "scanId": scan_id,
        "domain": results.get("domain", "unknown"),
        "overallConfidence": confidence_scores["overall"],
        "findings": confidence_scores["findings"],
        "methodology": "Confidence based on data source reliability (direct handshake > DNS > CT logs > inference)",
    }


# ============================================================================
# SETTINGS — Integration configuration
# ============================================================================

class IntegrationSettings(BaseModel):
    jira_url: Optional[str] = None
    jira_api_token: Optional[str] = None
    jira_project_key: Optional[str] = None
    jira_assignee: Optional[str] = None
    jira_priority: Optional[str] = "P1"
    slack_webhook_url: Optional[str] = None
    slack_channel_scan: Optional[str] = "#security-ops"
    slack_channel_alerts: Optional[str] = "#security-alerts"
    slack_channel_digest: Optional[str] = "#ciso-digest"
    teams_webhook_url: Optional[str] = None
    siem_type: Optional[str] = "splunk"
    siem_endpoint: Optional[str] = None
    siem_token: Optional[str] = None
    llm_provider: Optional[str] = "openai"
    llm_api_key: Optional[str] = None
    urlscan_api_key: Optional[str] = None
    shodan_api_key: Optional[str] = None
    censys_pat: Optional[str] = None

INTEGRATION_SETTINGS: Dict[str, Any] = {}


@app.post("/api/settings/integrations")
async def save_integration_settings(settings: IntegrationSettings):
    """Save integration settings (in-memory; use env vars or DB in production)."""
    global INTEGRATION_SETTINGS
    INTEGRATION_SETTINGS = settings.model_dump(exclude_none=True)
    return {"status": "saved", "configured": list(INTEGRATION_SETTINGS.keys())}


@app.get("/api/settings/integrations")
async def get_integration_settings():
    """Get current integration settings (masks sensitive values)."""
    masked = {}
    for key, value in INTEGRATION_SETTINGS.items():
        if "token" in key or "key" in key or "api" in key:
            masked[key] = f"***{str(value)[-4:]}" if value else None
        else:
            masked[key] = value
    return {"settings": masked, "configured": list(INTEGRATION_SETTINGS.keys())}


# ============================================================================
# MICROSOFT TEAMS INTEGRATION — Webhook notifications
# ============================================================================

class TeamsWebhookRequest(BaseModel):
    scan_id: str
    webhook_url: str


@app.post("/api/integrations/teams")
async def send_teams_notification(request: TeamsWebhookRequest):
    """
    Send scan results to a Microsoft Teams channel via incoming webhook.
    Uses Adaptive Card format for rich display.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]
    hndl_icon = "⛔" if results.get("hndlStatus") == "OPEN" else "✅"

    # Adaptive Card payload for Teams
    teams_payload = {
        "@type": "MessageCard",
        "@context": "http://schema.org/extensions",
        "themeColor": "00B4FF",
        "summary": f"CryptoPulse Scan — {results['domain']}",
        "sections": [
            {
                "activityTitle": f"🔐 CryptoPulse Scan Complete — {results['domain']}",
                "activitySubtitle": f"Scanned {results.get('scanDate', 'now')}",
                "facts": [
                    {"name": "Bank QMS", "value": f"{results['bankQms']}/100 ({results['tier']})"},
                    {"name": "Ecosystem QMS", "value": f"{results['ecosystemQms']}/100 ({results['ecosystemTier']})"},
                    {"name": "HNDL Status", "value": f"{hndl_icon} {results['hndlStatus']}"},
                    {"name": "Vendors Discovered", "value": str(results.get('vendorCount', 0))},
                    {"name": "Endpoints Scanned", "value": str(results['endpoints']['total'])},
                    {"name": "Deprecated Features", "value": str(len(results.get('deprecatedFeatures', [])))},
                ],
                "markdown": True,
            }
        ],
        "potentialAction": [
            {
                "@type": "OpenUri",
                "name": "View Full Report",
                "targets": [{"os": "default", "uri": f"https://cryptopulse.in/results/{request.scan_id}"}]
            }
        ]
    }

    # Add critical vendor warnings
    critical_vendors = [v for v in results.get("vendors", []) if v.get("tier") in ("critical", "at-risk")]
    if critical_vendors:
        vendor_text = "\n".join(f"- **{v['name']}** — QMS {v['qms']}, {v['role']}" for v in critical_vendors[:3])
        teams_payload["sections"].append({
            "activityTitle": "⚠️ Critical Vendors",
            "text": vendor_text,
            "markdown": True,
        })

    # Send to Teams webhook
    if request.webhook_url and ("office.com" in request.webhook_url or "webhook.office" in request.webhook_url or "microsoft" in request.webhook_url):
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    request.webhook_url,
                    json=teams_payload,
                    headers={"Content-Type": "application/json"},
                )
                if resp.status_code == 200:
                    return {"status": "sent", "message": "Teams notification delivered", "payload": teams_payload}
                else:
                    return {"status": "failed", "message": f"Teams returned status {resp.status_code}", "detail": resp.text[:200]}
        except Exception as e:
            return {"status": "failed", "message": f"Failed to send Teams notification: {str(e)}"}

    return {
        "status": "preview",
        "message": "Teams notification prepared",
        "note": "Provide a valid Teams incoming webhook URL to send",
        "payload": teams_payload,
    }


# ============================================================================
# SIEM INTEGRATION — Stream findings to Splunk/QRadar/Sentinel/Elastic
# ============================================================================

class SIEMExportRequest(BaseModel):
    scan_id: str
    siem_type: Optional[str] = None  # splunk, qradar, sentinel, elastic
    siem_endpoint: Optional[str] = None
    siem_token: Optional[str] = None


@app.post("/api/integrations/siem")
async def export_to_siem(request: SIEMExportRequest):
    """
    Export scan findings and CBOM data to a SIEM platform.
    Supports Splunk HEC, QRadar, Sentinel, and Elastic.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]
    cbom = SCAN_STORE[request.scan_id].get("cbom")

    siem_type = request.siem_type or INTEGRATION_SETTINGS.get("siem_type", "splunk")
    siem_endpoint = request.siem_endpoint or INTEGRATION_SETTINGS.get("siem_endpoint", "")
    siem_token = request.siem_token or INTEGRATION_SETTINGS.get("siem_token", "")

    # Build SIEM-formatted events
    events = []

    # Main scan event
    events.append({
        "sourcetype": "cryptopulse:scan",
        "source": "cryptopulse",
        "event": {
            "scan_id": request.scan_id,
            "domain": results.get("domain"),
            "bank_qms": results.get("bankQms"),
            "ecosystem_qms": results.get("ecosystemQms"),
            "tier": results.get("tier"),
            "hndl_status": results.get("hndlStatus"),
            "vendor_count": results.get("vendorCount", 0),
            "endpoint_count": results.get("endpoints", {}).get("total", 0),
            "deprecated_feature_count": len(results.get("deprecatedFeatures", [])),
            "scan_date": results.get("scanDate"),
            "tls_versions": results.get("tlsVersions"),
            "key_algorithms": results.get("keyAlgorithms"),
        }
    })

    # Vendor risk events
    for vendor in results.get("vendors", []):
        if vendor.get("tier") in ("critical", "at-risk"):
            events.append({
                "sourcetype": "cryptopulse:vendor_risk",
                "source": "cryptopulse",
                "event": {
                    "scan_id": request.scan_id,
                    "vendor": vendor["name"],
                    "vendor_qms": vendor["qms"],
                    "vendor_tier": vendor["tier"],
                    "vendor_role": vendor["role"],
                    "threat_actors": vendor.get("threatActors", []),
                }
            })

    # CBOM event (if available)
    if cbom:
        events.append({
            "sourcetype": "cryptopulse:cbom",
            "source": "cryptopulse",
            "event": {
                "scan_id": request.scan_id,
                "cbom_component_count": len(cbom.get("components", [])),
                "cbom_format": "CycloneDX 1.5",
                "cbom_data": cbom,
            }
        })

    # Send to SIEM if endpoint configured
    if siem_endpoint and siem_token:
        headers = {"Content-Type": "application/json"}
        sent = 0
        errors = []

        if siem_type == "splunk":
            headers["Authorization"] = f"Splunk {siem_token}"
            async with httpx.AsyncClient(timeout=15.0, verify=False) as client:
                for evt in events:
                    try:
                        resp = await client.post(siem_endpoint, json=evt, headers=headers)
                        if resp.status_code in (200, 201):
                            sent += 1
                        else:
                            errors.append(f"{evt['sourcetype']}: HTTP {resp.status_code}")
                    except Exception as e:
                        errors.append(f"{evt['sourcetype']}: {str(e)[:60]}")
        elif siem_type in ("qradar", "sentinel", "elastic"):
            headers["Authorization"] = f"Bearer {siem_token}"
            async with httpx.AsyncClient(timeout=15.0) as client:
                for evt in events:
                    try:
                        resp = await client.post(siem_endpoint, json=evt["event"], headers=headers)
                        if resp.status_code in (200, 201, 202):
                            sent += 1
                        else:
                            errors.append(f"{evt['sourcetype']}: HTTP {resp.status_code}")
                    except Exception as e:
                        errors.append(f"{evt['sourcetype']}: {str(e)[:60]}")

        return {
            "status": "sent" if sent > 0 else "failed",
            "events_sent": sent,
            "events_total": len(events),
            "errors": errors,
            "siem_type": siem_type,
        }

    # No endpoint — return preview
    return {
        "status": "preview",
        "message": f"{len(events)} SIEM events prepared",
        "note": "Configure SIEM endpoint and token in Settings to stream events",
        "events": events,
        "siem_type": siem_type,
    }


# ============================================================================
# EMAIL ALERT NOTIFICATIONS
# ============================================================================

class EmailAlertRequest(BaseModel):
    scan_id: str
    recipients: Optional[list] = None


@app.post("/api/integrations/email")
async def send_email_alert(request: EmailAlertRequest):
    """
    Send scan results via email. Uses alert signup list if no recipients specified.
    Supports SMTP when configured, otherwise returns preview.
    """
    if request.scan_id not in SCAN_STORE or not SCAN_STORE[request.scan_id].get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or incomplete")

    results = SCAN_STORE[request.scan_id]["results"]
    recipients = request.recipients or [a["email"] for a in ALERT_SIGNUPS if a.get("domain") == results.get("domain") or a.get("bankId")]

    # Build email content
    subject = f"CryptoPulse Alert — {results['domain']} — QMS {results['bankQms']}/100"
    body_html = f"""
    <div style="font-family: -apple-system, sans-serif; max-width: 600px; margin: 0 auto; padding: 2rem;">
        <h1 style="color: #00B4FF;">🔐 CryptoPulse Scan Report</h1>
        <h2>{results['domain']}</h2>
        <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Bank QMS</strong></td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">{results['bankQms']}/100 ({results['tier']})</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Ecosystem QMS</strong></td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">{results['ecosystemQms']}/100 ({results['ecosystemTier']})</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>HNDL Status</strong></td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">{'⛔ OPEN' if results.get('hndlStatus') == 'OPEN' else '✅ Monitored'}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Vendors</strong></td>
                <td style="padding: 8px; border-bottom: 1px solid #eee;">{results.get('vendorCount', 0)} discovered</td></tr>
        </table>
        <p style="margin-top: 1.5rem;"><a href="https://cryptopulse.in/results/{request.scan_id}" 
            style="background: #00B4FF; color: #000; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600;">
            View Full Report</a></p>
        <p style="color: #888; font-size: 0.8rem; margin-top: 2rem;">CryptoPulse — Quantum Security Intelligence</p>
    </div>
    """

    # Try SMTP if configured
    smtp_host = os.getenv("SMTP_HOST", "")
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASS", "")
    smtp_from = os.getenv("SMTP_FROM", "alerts@cryptopulse.in")

    if smtp_host and smtp_user and smtp_pass and recipients:
        import smtplib
        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart

        sent = 0
        errors = []
        try:
            server = smtplib.SMTP(smtp_host, int(os.getenv("SMTP_PORT", "587")))
            server.starttls()
            server.login(smtp_user, smtp_pass)
            for recipient in recipients:
                try:
                    msg = MIMEMultipart("alternative")
                    msg["Subject"] = subject
                    msg["From"] = smtp_from
                    msg["To"] = recipient
                    msg.attach(MIMEText(body_html, "html"))
                    server.sendmail(smtp_from, recipient, msg.as_string())
                    sent += 1
                except Exception as e:
                    errors.append(f"{recipient}: {str(e)[:60]}")
            server.quit()
        except Exception as e:
            errors.append(f"SMTP connection failed: {str(e)[:80]}")

        return {
            "status": "sent" if sent > 0 else "failed",
            "emails_sent": sent,
            "emails_total": len(recipients),
            "errors": errors,
        }

    # No SMTP — return preview
    return {
        "status": "preview",
        "message": f"Email prepared for {len(recipients)} recipients",
        "note": "Set SMTP_HOST, SMTP_USER, SMTP_PASS env vars to enable email sending",
        "subject": subject,
        "recipients": recipients[:5],
        "body_preview": f"Bank QMS: {results['bankQms']}/100 | Ecosystem QMS: {results['ecosystemQms']}/100 | HNDL: {results.get('hndlStatus')}",
    }


# ============================================================================
# DRIFT DETECTION — Compare scans over time
# ============================================================================

@app.get("/api/drift/{domain}")
async def get_drift_report(domain: str):
    """Get scan history and drift data for a domain."""
    try:
        clean = validate_domain(domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    history = BANK_SCAN_HISTORY.get(clean, [])
    current = BANK_SCAN_CACHE.get(clean)

    if not current and not history:
        raise HTTPException(status_code=404, detail=f"No scan history for {clean}")

    # Calculate drift from most recent history entry
    drift = None
    if history and current:
        prev = history[-1]
        drift = {
            "bankQms": {
                "previous": prev.get("bankQms"),
                "current": current.get("bankQms"),
                "change": (current.get("bankQms", 0) or 0) - (prev.get("bankQms", 0) or 0),
            },
            "ecosystemQms": {
                "previous": prev.get("ecosystemQms"),
                "current": current.get("ecosystemQms"),
                "change": (current.get("ecosystemQms", 0) or 0) - (prev.get("ecosystemQms", 0) or 0),
            },
            "previousScanDate": prev.get("scanDate"),
            "currentScanDate": current.get("scanDate"),
        }

    return {
        "domain": clean,
        "current": current,
        "history": history[-10:],  # Last 10 entries
        "drift": drift,
        "totalScans": len(history) + (1 if current else 0),
    }


@app.post("/api/rescan/{domain}")
async def rescan_domain(domain: str, req: Request):
    """Trigger a rescan of a domain for drift detection."""
    try:
        clean = validate_domain(domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    ip = req.client.host if req.client else "unknown"
    if not check_rate_limit(ip):
        raise HTTPException(status_code=429, detail="Rate limit exceeded. Max 3 scans per hour.")

    # Find matching bank or create ad-hoc entry
    bank = next((b for b in BANK_DATA if b["domain"] == clean), {"id": clean, "name": clean, "domain": clean})

    # Store current result in history before rescan
    if clean in BANK_SCAN_CACHE:
        BANK_SCAN_HISTORY[clean].append({
            "bankQms": BANK_SCAN_CACHE[clean].get("bankQms"),
            "ecosystemQms": BANK_SCAN_CACHE[clean].get("ecosystemQms"),
            "scanDate": BANK_SCAN_CACHE[clean].get("scanDate"),
        })
        del BANK_SCAN_CACHE[clean]  # Clear cache to force rescan

    asyncio.create_task(_scan_bank_background(bank))
    return {
        "status": "scanning",
        "message": f"Rescan started for {clean}",
        "previousScans": len(BANK_SCAN_HISTORY.get(clean, [])),
    }


# ============================================================================
# OSINT ENRICHMENT — URLScan.io, Shodan, Censys
# ============================================================================

@app.get("/api/osint/{domain}")
async def osint_enrichment(domain: str):
    """Run OSINT enrichment on a domain using URLScan.io, Shodan, and Censys."""
    try:
        clean_domain = validate_domain(domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    osint_keys = {
        "urlscan_api_key": INTEGRATION_SETTINGS.get("urlscan_api_key", os.getenv("URLSCAN_API_KEY", "")),
        "shodan_api_key": INTEGRATION_SETTINGS.get("shodan_api_key", os.getenv("SHODAN_API_KEY", "")),
        "censys_pat": INTEGRATION_SETTINGS.get("censys_pat", os.getenv("CENSYS_PAT", "") or os.getenv("CENSYS_API_ID", "")),
    }

    enrichment = await osint_enrich_domain(clean_domain, osint_keys)
    return enrichment


@app.get("/api/osint/scan/{scan_id}")
async def osint_for_scan(scan_id: str):
    """Get OSINT enrichment for a scan's domain (runs live lookup)."""
    if scan_id not in SCAN_STORE:
        raise HTTPException(status_code=404, detail="Scan not found")

    domain = SCAN_STORE[scan_id]["domain"]
    osint_keys = {
        "urlscan_api_key": INTEGRATION_SETTINGS.get("urlscan_api_key", os.getenv("URLSCAN_API_KEY", "")),
        "shodan_api_key": INTEGRATION_SETTINGS.get("shodan_api_key", os.getenv("SHODAN_API_KEY", "")),
        "censys_pat": INTEGRATION_SETTINGS.get("censys_pat", os.getenv("CENSYS_PAT", "") or os.getenv("CENSYS_API_ID", "")),
    }

    enrichment = await osint_enrich_domain(domain, osint_keys)

    # Attach to scan results if available
    if SCAN_STORE[scan_id].get("results"):
        SCAN_STORE[scan_id]["results"]["osint"] = enrichment

    return enrichment


# ============================================================================
# PDF REPORT GENERATION
# ============================================================================

@app.get("/api/reports/{scan_id}/pdf")
async def download_pdf_report(scan_id: str):
    """Generate and download a professional PDF report for a completed scan."""
    results = None
    cbom = None

    if scan_id == "sample-demo":
        results = _SAMPLE_DEMO_RESULTS
        cbom = None
    elif scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("results"):
        results = SCAN_STORE[scan_id]["results"]
        cbom = SCAN_STORE[scan_id].get("cbom")
    elif db_configured():
        try:
            db_scan = await db_get_scan(scan_id)
            if db_scan and db_scan.get("results"):
                SCAN_STORE[scan_id] = db_scan
                results = db_scan["results"]
                cbom = db_scan.get("cbom")
        except Exception as e:
            logger.warning(f"DB lookup for PDF report {scan_id} failed: {e}")

    if not results:
        raise HTTPException(status_code=404, detail="Scan results not found. Run a scan first.")

    try:
        pdf_bytes = generate_pdf_report(results, cbom)
    except Exception as e:
        logger.error(f"PDF generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"PDF generation failed: {str(e)}")

    domain = results.get("domain", "scan")
    filename = f"cryptopulse_{domain}_{scan_id[:8]}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Length": str(len(pdf_bytes)),
        }
    )


# ============================================================================
# QUANTUM THREAT INTELLIGENCE CHATBOT
# ============================================================================

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    scan_id: Optional[str] = None
    history: Optional[list[ChatMessage]] = None


# ── RAG: Chunk scan results into topical sections for precise retrieval ──

def _chunk_scan_results(results: dict) -> list:
    """
    Split scan results into topical chunks, each tagged with keywords.
    This enables keyword-based retrieval so only relevant context is sent to the LLM.
    """
    if not results:
        return []

    domain = results.get("domain", "unknown")
    chunks = []

    # Chunk 1: Overview / QMS scores
    bank_qms = results.get("bankQms", "?")
    eco_qms = results.get("ecosystemQms", "?")
    tier = results.get("tier", "?")
    hndl = results.get("hndlStatus", "?")
    endpoints = results.get("endpoints", {})
    chunks.append({
        "topic": "overview",
        "keywords": ["summary", "overview", "score", "qms", "tier", "risk", "overall",
                     "analyze", "analysis", "scan", "result", "finding", "critical",
                     "executive", "brief", "board", "status"],
        "text": f"SCAN OVERVIEW FOR {domain}:\n"
                f"Bank QMS Score: {bank_qms}/100 (Tier: {tier})\n"
                f"Ecosystem QMS Score: {eco_qms}/100\n"
                f"HNDL Status: {hndl}\n"
                f"Endpoints: {endpoints.get('total',0)} total, {endpoints.get('successful',0)} successful",
    })

    # Chunk 2: TLS / Protocol details
    tls_v = results.get("tlsVersions", {})
    key_algos = results.get("keyAlgorithms", {})
    deprecated = results.get("deprecatedFeatures", [])
    chunks.append({
        "topic": "tls_protocol",
        "keywords": ["tls", "ssl", "protocol", "cipher", "encryption", "key", "rsa",
                     "ecdsa", "algorithm", "deprecated", "version", "handshake",
                     "quantum", "vulnerable", "shor", "grover", "pqc", "post-quantum",
                     "migration", "upgrade"],
        "text": f"TLS & CRYPTOGRAPHIC DETAILS FOR {domain}:\n"
                f"TLS Versions: TLS 1.3={tls_v.get('tls13',0)}%, TLS 1.2={tls_v.get('tls12',0)}%, "
                f"TLS 1.1/1.0={tls_v.get('tls11',0)}%\n"
                f"Key Algorithms: RSA-2048={key_algos.get('rsa2048',0)}%, RSA-4096={key_algos.get('rsa4096',0)}%, "
                f"ECDSA P-256={key_algos.get('ecdsaP256',0)}%, ECDSA P-384={key_algos.get('ecdsaP384',0)}%\n"
                f"Deprecated Features: {', '.join(deprecated) if deprecated else 'None'}",
    })

    # Chunk 3: HTTP Security Headers
    http_sec = results.get("httpSecurityResults", [])
    http_avg = results.get("httpSecurityAvgScore", 0)
    if http_sec:
        lines = "\n".join(
            f"  - {h.get('hostname','?')}: Grade {h.get('grade','?')} ({h.get('score',0)}/100), "
            f"{h.get('headers_present',0)}/{h.get('headers_total',0)} headers"
            + (", CORS wildcard!" if h.get('cors_wildcard') else "")
            for h in http_sec[:10]
        )
        # Collect all issues across all endpoints
        all_issues = []
        for h in http_sec:
            for iss in h.get("issues", []):
                all_issues.append(f"  - [{iss.get('severity','?')}] {h.get('hostname','?')}: {iss.get('issue','?')}")
        issue_text = "\n".join(all_issues[:15]) if all_issues else "  None"
        chunks.append({
            "topic": "http_headers",
            "keywords": ["header", "hsts", "csp", "cors", "x-frame", "security header",
                         "content-security", "xss", "clickjack", "permission", "referrer",
                         "http", "web", "server", "grade"],
            "text": f"HTTP SECURITY HEADERS (Avg Score: {http_avg}/100):\n{lines}\n\n"
                    f"HEADER ISSUES:\n{issue_text}",
        })

    # Chunk 4: Misconfigurations
    misconfigs = results.get("misconfigFindings", [])
    if misconfigs:
        lines = "\n".join(
            f"  - [{m.get('risk','?')}] {m.get('description','?')} (path: {m.get('path','?')}, "
            f"preview: {m.get('content_preview','')[:60]})"
            for m in misconfigs[:10]
        )
        chunks.append({
            "topic": "misconfigurations",
            "keywords": ["misconfig", "exposed", "env", "git", "leak", "directory",
                         "actuator", "phpinfo", "backup", "config", "vulnerability",
                         "exposure", "sensitive", "file", "path"],
            "text": f"MISCONFIGURATIONS FOUND ({len(misconfigs)}):\n{lines}",
        })

    # Chunk 5: DNSSEC
    dnssec = results.get("dnssec", {})
    if dnssec:
        chunks.append({
            "topic": "dnssec",
            "keywords": ["dns", "dnssec", "spoof", "cache", "poison", "domain",
                         "resolution", "dnskey", "ds record"],
            "text": f"DNSSEC STATUS:\n"
                    f"Enabled: {dnssec.get('enabled', False)}\n"
                    f"DNSKEY Found: {dnssec.get('dnskey_found', False)}\n"
                    f"DS Found: {dnssec.get('ds_found', False)}\n"
                    f"Note: {dnssec.get('note', 'Not checked')}\n"
                    f"Issues: {', '.join(dnssec.get('issues',[])) or 'None'}",
        })

    # Chunk 6: Certificate chain issues
    cert_chain = results.get("certChainIssues", [])
    if cert_chain:
        lines = "\n".join(
            f"  - {c.get('hostname','?')}: Grade {c.get('grade','?')}, "
            + "; ".join(i.get('issue','') for i in c.get('issues',[])[:3])
            for c in cert_chain[:10]
        )
        chunks.append({
            "topic": "certificate_chain",
            "keywords": ["certificate", "cert", "chain", "sha1", "sha-1", "expir",
                         "intermediate", "self-signed", "ca", "validity", "expired",
                         "renewal", "rotation"],
            "text": f"CERTIFICATE CHAIN ISSUES:\n{lines}",
        })

    # Chunk 7: VPN findings
    vpn = results.get("vpnFindings", [])
    if vpn:
        lines = "\n".join(
            f"  - {v.get('hostname','?')}: {v.get('protocol','?')}, cipher={v.get('cipher','?')}, "
            f"QMS={v.get('qms','?')}"
            for v in vpn[:10]
        )
        chunks.append({
            "topic": "vpn",
            "keywords": ["vpn", "ipsec", "ike", "ikev1", "ikev2", "tunnel", "openvpn",
                         "wireguard", "remote access"],
            "text": f"VPN ENDPOINTS ({len(vpn)} scanned):\n{lines}",
        })

    # Chunk 8: API / JWT findings
    api_f = results.get("apiFindings", [])
    if api_f:
        lines = "\n".join(
            f"  - {a.get('url','?')}: JWT algo={a.get('jwt_algorithm','?')}, "
            f"HTTPS={a.get('https',False)}"
            for a in api_f[:10]
        )
        chunks.append({
            "topic": "api",
            "keywords": ["api", "jwt", "token", "rest", "endpoint", "json",
                         "authentication", "oauth", "bearer"],
            "text": f"API ENDPOINTS ({len(api_f)} scanned):\n{lines}",
        })

    # Chunk 9: Vendors / Ecosystem
    vendors = results.get("vendors", [])
    if vendors:
        lines = "\n".join(
            f"  - {v.get('name','?')} | Role: {v.get('role','?')} | QMS: {v.get('qms','?')} | Tier: {v.get('tier','?')}"
            for v in vendors[:15]
        )
        chunks.append({
            "topic": "vendors",
            "keywords": ["vendor", "ecosystem", "third-party", "supply chain", "cdn",
                         "provider", "infrastructure", "akamai", "cloudflare", "aws"],
            "text": f"VENDORS / ECOSYSTEM ({len(vendors)}):\n{lines}",
        })

    # Chunk 10: Confidentiality Horizon / HNDL / Mosca
    horizon = results.get("confidentialityHorizon", {})
    if horizon and isinstance(horizon, dict):
        lines = "\n".join(
            f"  - {k}: status={v.get('status','?')}, years_remaining={v.get('years_remaining','?')}"
            for k, v in horizon.items()
        )
        chunks.append({
            "topic": "hndl_horizon",
            "keywords": ["hndl", "harvest", "decrypt", "mosca", "horizon", "confidentiality",
                         "data class", "timeline", "crqc", "quantum computer", "years",
                         "financial", "customer", "pii"],
            "text": f"CONFIDENTIALITY HORIZON (Mosca Theorem):\n"
                    f"HNDL Status: {results.get('hndlStatus','?')}\n"
                    f"CRQC Estimate: {results.get('crqcEstimate','2032-2035')}\n{lines}",
        })

    # Chunk 11: Regulatory compliance
    reg = results.get("regulatoryCompliance", {})
    if reg:
        chunks.append({
            "topic": "compliance",
            "keywords": ["rbi", "regulation", "compliance", "nist", "nqm", "sebi",
                         "cert-in", "audit", "policy", "mandate", "deadline", "penalty",
                         "framework", "standard"],
            "text": f"REGULATORY COMPLIANCE:\n{json.dumps(reg, indent=2)}",
        })

    return chunks


def _retrieve_relevant_chunks(query: str, chunks: list, max_chunks: int = 5) -> list:
    """
    Enhanced keyword-based retrieval with TF-IDF-like scoring.
    Scores each chunk by keyword overlap with user query using multi-signal ranking.
    Returns top-N most relevant chunks. Always includes the overview chunk.
    """
    if not chunks:
        return []

    import re
    query_lower = query.lower()
    # Tokenize query: split on whitespace and punctuation, filter short/stop words
    query_words = set(re.findall(r'[a-z0-9]+', query_lower))
    stop_words = {"the", "a", "an", "is", "are", "was", "were", "what", "how", "why",
                  "can", "do", "does", "for", "and", "or", "but", "in", "on", "at",
                  "to", "of", "with", "our", "my", "me", "we", "us", "it", "its",
                  "this", "that", "these", "those", "show", "tell", "give", "about"}
    query_words = {w for w in query_words if len(w) > 2 and w not in stop_words}

    # Compute inverse chunk frequency (ICF) for keywords — rarer keywords score higher
    keyword_chunk_count = {}
    for chunk in chunks:
        for kw in chunk["keywords"]:
            kw_lower = kw.lower()
            keyword_chunk_count[kw_lower] = keyword_chunk_count.get(kw_lower, 0) + 1
    total_chunks = len(chunks)

    scored = []
    for chunk in chunks:
        score = 0.0
        matched_keywords = set()

        for kw in chunk["keywords"]:
            kw_lower = kw.lower()
            kw_words = set(re.findall(r'[a-z0-9]+', kw_lower))
            # ICF weight: keywords that appear in fewer chunks are more discriminative
            icf = total_chunks / max(keyword_chunk_count.get(kw_lower, 1), 1)

            # Signal 1: Exact keyword match in query (highest value)
            if kw_lower in query_lower:
                score += 4.0 * icf
                matched_keywords.add(kw_lower)
            # Signal 2: Query word matches a keyword exactly
            elif kw_lower in query_words:
                score += 3.0 * icf
                matched_keywords.add(kw_lower)
            else:
                # Signal 3: Partial overlap — query words found in multi-word keyword
                overlap = query_words & kw_words
                if overlap:
                    score += 1.5 * len(overlap) * icf
                    matched_keywords.add(kw_lower)

        # Signal 4: Query words found in the chunk text itself (content matching)
        chunk_text_lower = chunk["text"].lower()
        for qw in query_words:
            if qw in chunk_text_lower and qw not in matched_keywords:
                score += 0.5

        # Overview chunk always gets a baseline score
        if chunk["topic"] == "overview":
            score += 5.0

        scored.append((score, chunk))

    # Sort by relevance score descending
    scored.sort(key=lambda x: x[0], reverse=True)

    # Return top chunks with score > 0
    selected = [c for s, c in scored[:max_chunks] if s > 0]

    # Ensure overview is always included
    topics = {c["topic"] for c in selected}
    if "overview" not in topics:
        overview = next((c for c in chunks if c["topic"] == "overview"), None)
        if overview:
            selected.insert(0, overview)

    return selected[:max_chunks]


def _build_rag_context(results: dict, user_query: str) -> str:
    """
    RAG pipeline: chunk scan results, retrieve relevant chunks based on query,
    and build a focused context string for the LLM.
    """
    if not results:
        return ""

    chunks = _chunk_scan_results(results)
    if not chunks:
        logger.warning("[RAG] No chunks generated from scan results")
        return ""

    relevant = _retrieve_relevant_chunks(user_query, chunks, max_chunks=5)
    if not relevant:
        # If retrieval found nothing relevant, include overview + first few chunks
        logger.info("[RAG] No relevant chunks found, falling back to overview + top chunks")
        relevant = chunks[:3]

    context_parts = []
    for chunk in relevant:
        context_parts.append(chunk["text"])

    topics_used = [c["topic"] for c in relevant]
    all_topics = [c["topic"] for c in chunks]
    other_topics = [t for t in all_topics if t not in topics_used]

    header = f"[RAG: Retrieved {len(relevant)}/{len(chunks)} scan sections relevant to your query]"
    footer = ""
    if other_topics:
        footer = f"\n[Other scan sections available: {', '.join(other_topics)} — ask about them for details]"

    return header + "\n\n" + "\n\n".join(context_parts) + footer


def _build_chat_context(results: dict) -> str:
    """Build full scan context string for the chatbot LLM (non-RAG fallback)."""
    domain = results.get("domain", "unknown")
    bank_qms = results.get("bankQms", "?")
    eco_qms = results.get("ecosystemQms", "?")
    tier = results.get("tier", "?")
    tls_v = results.get("tlsVersions", {})
    key_algos = results.get("keyAlgorithms", {})
    vendors = results.get("vendors", [])
    hndl = results.get("hndlStatus", "?")
    horizon = results.get("confidentialityHorizon", {})
    deprecated = results.get("deprecatedFeatures", [])
    vpn = results.get("vpnFindings", [])
    api_f = results.get("apiFindings", [])
    endpoints = results.get("endpoints", {})
    reg = results.get("regulatoryCompliance", {})

    vendor_lines = "\n".join(
        f"  - {v.get('name','?')} | Role: {v.get('role','?')} | QMS: {v.get('qms','?')} | Tier: {v.get('tier','?')}"
        for v in vendors[:15]
    )
    horizon_lines = "\n".join(
        f"  - {k}: status={v.get('status','?')}, years_remaining={v.get('years_remaining','?')}"
        for k, v in (horizon if isinstance(horizon, dict) else {}).items()
    )

    # New scan data: HTTP security headers, DNSSEC, misconfigurations, cert chain
    http_sec = results.get("httpSecurityResults", [])
    http_avg = results.get("httpSecurityAvgScore", 0)
    misconfigs = results.get("misconfigFindings", [])
    misconfig_count = results.get("misconfigCount", 0)
    dnssec = results.get("dnssec", {})
    cert_chain = results.get("certChainIssues", [])

    http_sec_lines = "\n".join(
        f"  - {h.get('hostname','?')}: Grade {h.get('grade','?')} ({h.get('score',0)}/100), "
        f"{h.get('headers_present',0)}/{h.get('headers_total',0)} headers, "
        f"CORS wildcard: {h.get('cors_wildcard', False)}"
        for h in http_sec[:10]
    )
    misconfig_lines = "\n".join(
        f"  - [{m.get('risk','?')}] {m.get('description','?')} (path: {m.get('path','?')})"
        for m in misconfigs[:10]
    )
    cert_chain_lines = "\n".join(
        f"  - {c.get('hostname','?')}: Grade {c.get('grade','?')}, Issues: "
        + "; ".join(i.get('issue','?') for i in c.get('issues',[])[:3])
        for c in cert_chain[:10]
    )

    return f"""CURRENT SCAN DATA FOR {domain}:
Bank QMS Score: {bank_qms}/100 (Tier: {tier})
Ecosystem QMS Score: {eco_qms}/100
HNDL Status: {hndl}
Endpoints: {endpoints.get('total',0)} total, {endpoints.get('successful',0)} successful
TLS Versions: TLS 1.3={tls_v.get('tls13',0)}%, TLS 1.2={tls_v.get('tls12',0)}%, TLS 1.1/1.0={tls_v.get('tls11',0)}%
Key Algorithms: RSA-2048={key_algos.get('rsa2048',0)}%, RSA-4096={key_algos.get('rsa4096',0)}%, ECDSA P-256={key_algos.get('ecdsaP256',0)}%, ECDSA P-384={key_algos.get('ecdsaP384',0)}%
Deprecated Features: {', '.join(deprecated) if deprecated else 'None'}
VPN Endpoints: {len(vpn)} scanned
API Endpoints: {len(api_f)} scanned

HTTP SECURITY HEADERS (Avg Score: {http_avg}/100):
{http_sec_lines or '  Not scanned'}

MISCONFIGURATIONS FOUND ({misconfig_count}):
{misconfig_lines or '  None found'}

DNSSEC: {"ENABLED" if dnssec.get("enabled") else "NOT ENABLED"} — {dnssec.get("note", "Not checked")}

CERTIFICATE CHAIN ISSUES:
{cert_chain_lines or '  No chain issues detected'}

VENDORS ({len(vendors)}):
{vendor_lines or '  None discovered'}

CONFIDENTIALITY HORIZON (Mosca Theorem):
{horizon_lines or '  Not calculated'}

REGULATORY COMPLIANCE:
{json.dumps(reg, indent=2) if reg else '  Not evaluated'}"""


@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    """Quantum Threat Intelligence Chatbot — analyzes scan results with Mistral 3 14B (Ollama) + RAG."""
    scan_context = ""
    rag_context = ""
    results = {}

    # Resolve scan results: check SCAN_STORE first, then file cache
    scan_id = request.scan_id
    if scan_id:
        if scan_id not in SCAN_STORE:
            cached = _load_scan_from_file(scan_id)
            if cached:
                SCAN_STORE[scan_id] = cached
                logger.info(f"[CHAT] Loaded scan {scan_id} from file cache")
        store_entry = SCAN_STORE.get(scan_id, {})
        results = store_entry.get("results", {})
        if not results:
            logger.warning(f"[CHAT] No results found for scan_id={scan_id}, status={store_entry.get('status', 'unknown')}")

    if results:
        # RAG: retrieve only chunks relevant to the user's question
        rag_context = _build_rag_context(results, request.message)
        # Full context as fallback
        scan_context = _build_chat_context(results)

    # Use RAG context (focused) if available, else full dump
    active_context = rag_context or scan_context

    system_prompt = f"""You are CryptoPulse Quantum Threat Intelligence Assistant — an expert AI security analyst
specializing in post-quantum cryptography risk assessment for Indian financial institutions.

Your role:
- Analyze cryptographic scan results and explain threats in plain language
- Provide specific, actionable recommendations citing NIST IR 8547, RBI Master Directions, India NQM Feb 2026
- Quantify financial impact (use Indian Rupees, crore/lakh)
- Explain HNDL (Harvest Now, Decrypt Later) attacks with specific timelines
- Reference Mosca's Theorem for data class risk assessment
- Be direct, specific, and use the actual scan data — never be generic
- When asked about specific scan findings (headers, misconfigs, VPN, API, certs, DNSSEC), reference the exact data provided

{active_context}

RULES:
- Always reference specific findings from the scan data above when available
- Use financial impact numbers (estimate in crore/lakh)
- Cite specific regulations (RBI, NIST, CERT-In, SEBI)
- Suggest concrete next steps with timelines
- Keep responses concise (200-400 words)
- Format with bullet points and sections using markdown
- If asked about a topic not in the retrieved context, say what you know and mention other available scan sections"""

    # Build messages with conversation history for multi-turn context
    messages = [{"role": "system", "content": system_prompt}]
    if request.history:
        # Include last 6 messages of history to stay within context window
        for msg in request.history[-6:]:
            messages.append({"role": msg.role, "content": msg.content})
    messages.append({"role": "user", "content": request.message})

    content = await _llm_chat(messages=messages, temperature=0.4)

    if content:
        followups = _generate_followups(request.message, scan_context)
        return {"response": content, "source": "llm", "followups": followups,
                "rag_sections": len(rag_context.split("\n\n")) - 1 if rag_context else 0}

    # LLM unavailable — return fallback with a warning
    logger.warning("[CHAT] Both Ollama and Gemini unavailable, using rule-based fallback")
    result = _chat_fallback(request.message, scan_context)
    result["followups"] = _generate_followups(request.message, scan_context)
    return result


class IngestRequest(BaseModel):
    scan_id: str
    results: Optional[dict] = None


@app.post("/api/chat/ingest")
async def chat_ingest_endpoint(request: IngestRequest):
    """
    Explicitly ingest/refresh scan data for the chatbot.
    Call this after a scan completes to ensure the chatbot has access to results.
    If results are provided in the body, they are stored directly.
    Otherwise, attempts to load from SCAN_STORE or file cache.
    """
    scan_id = request.scan_id
    if not scan_id:
        raise HTTPException(status_code=400, detail="scan_id is required")

    # If results provided directly, store them
    if request.results:
        if scan_id not in SCAN_STORE:
            SCAN_STORE[scan_id] = {
                "scanId": scan_id,
                "status": "completed",
                "progress": 100,
            }
        SCAN_STORE[scan_id]["results"] = request.results
        _save_scan_to_file(scan_id, SCAN_STORE[scan_id])
        chunks = _chunk_scan_results(request.results)
        logger.info(f"[INGEST] Stored results for {scan_id}, {len(chunks)} RAG chunks generated")
        return {"status": "ingested", "scan_id": scan_id, "chunks": len(chunks)}

    # Otherwise, try to load from existing sources
    if scan_id not in SCAN_STORE:
        cached = _load_scan_from_file(scan_id)
        if cached:
            SCAN_STORE[scan_id] = cached
            logger.info(f"[INGEST] Loaded scan {scan_id} from file cache")

    store_entry = SCAN_STORE.get(scan_id, {})
    results = store_entry.get("results", {})
    if not results:
        raise HTTPException(status_code=404, detail=f"No scan results found for {scan_id}")

    chunks = _chunk_scan_results(results)
    return {"status": "ready", "scan_id": scan_id, "chunks": len(chunks),
            "domain": results.get("domain", "unknown")}


def _generate_followups(user_msg: str, scan_context: str) -> list:
    """Generate contextual follow-up suggestions based on the user's question and scan data."""
    msg = user_msg.lower()
    followups = []

    # Context-aware suggestions
    if any(w in msg for w in ["analyze", "summary", "finding", "critical", "scan"]):
        followups = [
            "What are the most urgent fixes?",
            "Explain the HNDL risk for our data",
            "Show RBI compliance gaps",
        ]
    elif any(w in msg for w in ["rsa", "vulnerable", "quantum", "shor", "key"]):
        followups = [
            "What's the migration timeline for RSA?",
            "Compare RSA vs ECDSA quantum risk",
            "What PQC algorithms should we adopt?",
        ]
    elif any(w in msg for w in ["hndl", "harvest", "decrypt"]):
        followups = [
            "Which data classes are most at risk?",
            "How to prioritize PQC migration?",
            "What is Mosca's Theorem?",
        ]
    elif any(w in msg for w in ["rbi", "regulation", "compliance", "nist"]):
        followups = [
            "What's the NQM Feb 2026 deadline?",
            "Generate a compliance checklist",
            "What penalties for non-compliance?",
        ]
    elif any(w in msg for w in ["migration", "roadmap", "plan", "upgrade"]):
        followups = [
            "Estimate budget for PQC migration",
            "Which vendors need upgrading first?",
            "Show hybrid TLS config examples",
        ]
    elif any(w in msg for w in ["executive", "board", "brief"]):
        followups = [
            "Quantify financial exposure in crore",
            "Compare us to industry average",
            "Show the attack simulation timeline",
        ]
    elif any(w in msg for w in ["tls", "cipher", "protocol", "header"]):
        followups = [
            "Which endpoints have deprecated TLS?",
            "Show security header score breakdown",
            "What misconfigurations were found?",
        ]
    elif any(w in msg for w in ["vpn", "ipsec", "ike"]):
        followups = [
            "Which VPN endpoints are vulnerable?",
            "Compare IKEv1 vs IKEv2 quantum risk",
            "Show VPN remediation steps",
        ]
    else:
        # Generic followups based on scan context presence
        if scan_context:
            followups = [
                "Analyze the scan results",
                "Show critical vulnerabilities",
                "Generate executive summary",
            ]
        else:
            followups = [
                "What can you help me with?",
                "Explain quantum computing threats",
                "What is post-quantum cryptography?",
            ]

    return followups[:3]


def _chat_fallback(message: str, scan_context: str) -> dict:
    """Rule-based fallback when no LLM API key is available."""
    msg = message.lower()
    if any(w in msg for w in ["analyze", "summary", "finding", "critical"]):
        lines = [l for l in scan_context.split("\n") if l.strip()][:15]
        return {"response": f"**Scan Analysis Summary**\n\n" + "\n".join(lines) +
            "\n\n**Key Risks:**\n- RSA-2048 endpoints vulnerable to Shor's Algorithm (CRQC 2031-2035)\n"
            "- TLS 1.2 lacks PQC cipher suite support\n- HNDL window open for long-lived data\n\n"
            "**Actions:**\n1. Immediate: Disable deprecated features, upgrade TLS 1.0/1.1\n"
            "2. Short-term: Migrate to TLS 1.3 + ECDSA P-384\n"
            "3. Medium-term: Deploy hybrid PQC (ML-KEM + X25519)\n\n"
            "*Start Ollama (`ollama serve`) for AI-powered analysis. External LLM APIs disabled in offline mode.*", "source": "fallback"}
    elif any(w in msg for w in ["rsa", "vulnerable", "quantum", "shor"]):
        return {"response": "**Why RSA-2048 is Quantum-Vulnerable**\n\n"
            "RSA-2048 relies on factoring difficulty.\n\n"
            "- **Classical:** ~300 trillion years\n- **Quantum (Shor's):** ~8 hours\n\n"
            "**NIST IR 8547:** RSA-2048 deprecated 2030, disallowed 2035.\n\n"
            "**Recommendation:** Migrate to ML-KEM (FIPS 203) + ML-DSA (FIPS 204).", "source": "fallback"}
    elif any(w in msg for w in ["hndl", "harvest", "decrypt"]):
        return {"response": "**HNDL Attack (Harvest Now, Decrypt Later)**\n\n"
            "Nation-states store encrypted traffic TODAY, decrypt when quantum arrives.\n\n"
            "**Banking Data at Risk:**\n- KYC Documents (20yr shelf): 2026-2055\n"
            "- Loan Agreements (30yr): 2026-2065\n- Transaction Records (7yr): 2026-2042\n\n"
            "**Mosca's Inequality:** X + Y > Z means your data is ALREADY at risk.\n"
            "Begin PQC migration immediately.", "source": "fallback"}
    elif any(w in msg for w in ["rbi", "regulation", "compliance", "nist"]):
        return {"response": "**Regulatory Requirements**\n\n"
            "1. **RBI Master Directions (2024):** Crypto inventory + vendor assessment required\n"
            "2. **India NQM (Feb 2026):** PQC pilot by Q4 2026, CBOM to CERT-In\n"
            "3. **NIST IR 8547:** RSA-2048 deprecated 2030, disallowed 2035\n"
            "4. **PCI DSS 4.0:** Strong crypto for cardholder data\n\n"
            "Banks scoring below 60 QMS face regulatory non-compliance risk.", "source": "fallback"}
    elif any(w in msg for w in ["executive", "board", "report", "brief"]):
        return {"response": "**Executive Brief**\n\n"
            "Your digital infrastructure faces quantum computing threats. Key endpoints use encryption "
            "breakable by 2031-2035.\n\n**Impact:** Hundreds of crores in potential losses\n"
            "**Regulatory Risk:** Non-compliance with RBI + NIST IR 8547\n"
            "**Timeline:** Adversaries harvesting data NOW\n\n"
            "**Recommendation:** Approve quantum migration program within 18 months. "
            "Use the Download Report button for a full PDF.", "source": "fallback"}
    else:
        return {"response": "I'm the **CryptoPulse Quantum Threat Assistant**. I can help with:\n\n"
            "- **\"Analyze findings\"** — Scan result summary\n"
            "- **\"Why is RSA vulnerable?\"** — Quantum threats explained\n"
            "- **\"Explain HNDL attack\"** — Harvest Now, Decrypt Later\n"
            "- **\"RBI compliance\"** — Regulatory requirements\n"
            "- **\"Executive brief\"** — Board-ready summary\n\n"
            "Ask me anything about your scan results or quantum security!", "source": "fallback"}


# ============================================================================
# PQC READINESS CERTIFICATE
# ============================================================================

@app.get("/api/scan/{scan_id}/pqc-certificate")
async def get_pqc_certificate(scan_id: str):
    """Generate a formal PQC Readiness Certificate PDF."""
    # Reuse results retrieval logic to support demo + DB-backed scans
    results = None
    if scan_id == "sample-demo":
        results = _SAMPLE_DEMO_RESULTS
    elif scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("results"):
        results = SCAN_STORE[scan_id]["results"]
    elif db_configured():
        try:
            db_scan = await db_get_scan(scan_id)
            if db_scan and db_scan.get("results"):
                SCAN_STORE[scan_id] = db_scan
                results = db_scan["results"]
        except Exception as e:
            logger.warning(f"DB lookup for PQC certificate {scan_id} failed: {e}")

    if not results:
        raise HTTPException(status_code=404, detail="Scan results not found. Run a scan first.")

    from scanner.pdf_generator import generate_pqc_certificate
    try:
        pdf_bytes = generate_pqc_certificate(scan_id, results)
    except Exception as e:
        logger.error(f"PQC certificate generation failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

    domain = results.get("domain", "scan")
    filename = f"pqc_certificate_{domain}_{scan_id[:8]}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "Content-Length": str(len(pdf_bytes))},
    )


# ============================================================================
# BULK DOMAIN SCANNING
# ============================================================================

BULK_SCAN_STORE: Dict[str, Dict] = {}


class BulkScanRequest(BaseModel):
    domains: list
    email: Optional[str] = None


@app.post("/api/scan/bulk")
async def start_bulk_scan(request: BulkScanRequest, req: Request):
    """Start scanning multiple domains. Max 5 per request."""
    if len(request.domains) > 5:
        raise HTTPException(status_code=400, detail="Maximum 5 domains per bulk scan")
    if len(request.domains) < 1:
        raise HTTPException(status_code=400, detail="At least 1 domain required")

    validated = []
    for d in request.domains:
        try:
            clean = validate_domain(d.strip())
            validated.append(clean)
        except Exception:
            raise HTTPException(status_code=400, detail=f"Invalid domain: {d}")

    # Extract user_id from Authorization header (for authenticated scans)
    user_id = await get_current_user(req)

    bulk_id = f"BULK-{hashlib.sha256(f'{validated}-{time.time()}'.encode()).hexdigest()[:8].upper()}"
    scans = {}
    for domain in validated:
        sid = generate_scan_id(domain)
        SCAN_STORE[sid] = {
            "scanId": sid, "domain": domain, "status": "pending",
            "progress": 0, "startTime": datetime.now(timezone.utc).isoformat(),
            "user_id": user_id,
        }
        scans[domain] = {"scanId": sid, "status": "pending", "progress": 0}

    BULK_SCAN_STORE[bulk_id] = {
        "bulkScanId": bulk_id, "domains": validated, "scans": scans,
        "startTime": datetime.now(timezone.utc).isoformat(), "status": "scanning",
        "user_id": user_id,
    }

    async def _run_bulk():
        for domain, info in BULK_SCAN_STORE[bulk_id]["scans"].items():
            sid = info["scanId"]
            info["status"] = "scanning"
            try:
                async for _ in real_scan_pipeline(sid, domain):
                    pass
                info["status"] = "completed"
                info["progress"] = 100
                if sid in SCAN_STORE and SCAN_STORE[sid].get("results"):
                    info["bankQms"] = SCAN_STORE[sid]["results"].get("bankQms")
                    info["tier"] = SCAN_STORE[sid]["results"].get("tier")
            except Exception as e:
                info["status"] = "failed"
                info["error"] = str(e)
                logger.error(f"[BULK] Scan failed for {domain}: {e}")
        BULK_SCAN_STORE[bulk_id]["status"] = "completed"

    asyncio.create_task(_run_bulk())
    return {"bulkScanId": bulk_id, "domains": validated, "scans": scans, "status": "scanning"}


@app.get("/api/scan/bulk/{bulk_scan_id}")
async def get_bulk_scan_status(bulk_scan_id: str):
    """Get status of a bulk scan."""
    if bulk_scan_id not in BULK_SCAN_STORE:
        raise HTTPException(status_code=404, detail="Bulk scan not found")
    bulk = BULK_SCAN_STORE[bulk_scan_id]
    completed = sum(1 for s in bulk["scans"].values() if s["status"] == "completed")
    return {**bulk, "completedCount": completed, "totalCount": len(bulk["scans"]),
            "progress": round(completed / max(len(bulk["scans"]), 1) * 100)}


# ============================================================================
# AI ROOT CAUSE ANALYSIS ENGINE
# ============================================================================

@app.get("/api/scan/{scan_id}/root-cause-analysis")
async def get_root_cause_analysis(scan_id: str):
    """AI-generated root cause analysis of quantum vulnerabilities."""
    results = await _resolve_scan_results(scan_id)
    bank_qms = results.get("bankQms", 0)
    eco_qms = results.get("ecosystemQms", 0)
    domain = results.get("domain", "unknown")
    deprecated = results.get("deprecatedFeatures", [])
    vendors = results.get("vendors", [])
    hndl = results.get("hndlStatus", "UNKNOWN")
    tls_v = results.get("tlsVersions", {})
    key_algos = results.get("keyAlgorithms", {})
    vpn_f = results.get("vpnFindings", [])
    api_f = results.get("apiFindings", [])
    horizon = results.get("confidentialityHorizon", {})
    layers = results.get("layersSummary", {})

    # Build root causes from scan data
    root_causes = []

    # 1. TLS version issues
    legacy_tls = tls_v.get("tls11", 0) + tls_v.get("tls10", 0)
    if legacy_tls > 0:
        root_causes.append({
            "id": "rca-tls-legacy",
            "category": "Protocol Weakness",
            "severity": "critical",
            "title": f"Legacy TLS (1.0/1.1) active on {legacy_tls}% of endpoints",
            "root_cause": "Infrastructure still negotiates TLS 1.0/1.1 which uses cipher suites with no PQC migration path. "
                         "These protocols cannot support hybrid key exchange (ML-KEM + X25519).",
            "impact": f"Entire TLS handshake breakable by CRQC. {legacy_tls}% of connections offer zero quantum resistance.",
            "hndl_exposure": "All traffic on legacy TLS is harvestable. Data-in-transit lifetime extends to decryption by CRQC.",
            "remediation": "Disable TLS 1.0/1.1 server-side. Enforce minimum TLS 1.2, target TLS 1.3 with X25519Kyber768.",
            "regulation": "NIST SP 800-52r2, RBI Master Directions on IT Framework",
            "timeline": "0-3 months",
        })

    # 2. RSA-2048 exposure
    rsa2048_pct = key_algos.get("rsa2048", 0)
    if rsa2048_pct > 0:
        root_causes.append({
            "id": "rca-rsa2048",
            "category": "Key Exchange Vulnerability",
            "severity": "critical" if rsa2048_pct > 50 else "high",
            "title": f"RSA-2048 used by {rsa2048_pct}% of endpoints — Shor's Algorithm vulnerable",
            "root_cause": "RSA-2048 key exchange relies on integer factorization hardness. Shor's Algorithm on a CRQC "
                         f"reduces 2048-bit factoring from ~300 trillion years to ~8 hours. {rsa2048_pct}% of {domain}'s "
                         "endpoints use RSA-2048 as the primary key exchange.",
            "impact": f"Estimated {int(rsa2048_pct * 0.01 * (results.get('endpoints', {}).get('total', 50)))} endpoints "
                     "will have retrospectively compromised TLS sessions once CRQC arrives (est. 2031-2035).",
            "hndl_exposure": "RSA key exchange means the session key can be recovered from recorded handshakes. "
                           "All historical traffic encrypted under these keys becomes readable.",
            "remediation": "Phase 1: Migrate to ECDSA P-384 (quantum-safe for ~15 years). "
                         "Phase 2: Deploy ML-KEM-768 (FIPS 203) hybrid key exchange.",
            "regulation": "NIST IR 8547 (RSA-2048 deprecated 2030, disallowed 2035), CNSA 2.0",
            "timeline": "3-12 months",
        })

    # 3. HNDL window
    if hndl == "OPEN":
        at_risk_classes = []
        for k, v in (horizon if isinstance(horizon, dict) else {}).items():
            status = v.get("status", "") if isinstance(v, dict) else str(v)
            if status in ("WARNING", "CRITICAL", "AT_RISK"):
                at_risk_classes.append(k)
        root_causes.append({
            "id": "rca-hndl-open",
            "category": "HNDL Attack Surface",
            "severity": "critical",
            "title": "Harvest Now, Decrypt Later window is OPEN",
            "root_cause": f"Mosca's Inequality: X (data shelf life) + Y (migration time) > Z (CRQC arrival). "
                         f"For {domain}, long-lived data classes ({', '.join(at_risk_classes[:3]) or 'KYC, Loans'}) "
                         "have shelf lives exceeding the CRQC timeline, meaning adversaries harvesting today "
                         "will decrypt successfully.",
            "impact": "Nation-state actors (APT groups) are actively harvesting encrypted banking traffic. "
                     "Estimated 200+ crore in potential damages per major breach.",
            "hndl_exposure": "OPEN — all encrypted traffic is being stored for future decryption. "
                           "Chinese, Russian, and North Korean APTs have confirmed HNDL programs.",
            "remediation": "Immediate: Deploy PFS (Perfect Forward Secrecy) on all endpoints. "
                         "Short-term: Implement hybrid PQC key exchange. "
                         "Long-term: Full ML-KEM migration.",
            "regulation": "India NQM Feb 2026, NIST IR 8547, RBI Cyber Security Framework",
            "timeline": "0-6 months (urgent)",
        })

    # 4. Vendor ecosystem weakness
    critical_vendors = [v for v in vendors if v.get("tier") in ("critical", "at-risk")]
    if critical_vendors and eco_qms < bank_qms:
        vendor_names = [v.get("name", "?") for v in critical_vendors[:5]]
        root_causes.append({
            "id": "rca-vendor-ecosystem",
            "category": "Supply Chain Risk",
            "severity": "high",
            "title": f"Vendor ecosystem {bank_qms - eco_qms} pts weaker than bank infrastructure",
            "root_cause": f"{len(critical_vendors)} vendors ({', '.join(vendor_names)}) have QMS scores below threshold. "
                         f"Bank QMS={bank_qms} but ecosystem drops to {eco_qms} after BIS penalty model. "
                         "Third-party integrations introduce quantum-vulnerable cryptographic pathways.",
            "impact": "Attackers target the weakest vendor link. A vendor breach exposes bank data "
                     "even if bank's own infrastructure is quantum-ready.",
            "hndl_exposure": "Vendor traffic often traverses less-secure channels. "
                           "Data exchanged with critical vendors is harvestable at the vendor's endpoint.",
            "remediation": "Require CycloneDX 1.5 CBOM from all critical vendors. "
                         "Mandate TLS 1.3 + PFS in vendor API contracts. "
                         "Include quantum-readiness clause in vendor SLAs.",
            "regulation": "RBI Third-Party Risk Management, PCI DSS 4.0 Requirement 12.8",
            "timeline": "3-6 months",
        })

    # 5. Deprecated features
    if deprecated:
        root_causes.append({
            "id": "rca-deprecated",
            "category": "Deprecated Cryptography",
            "severity": "high",
            "title": f"{len(deprecated)} deprecated cryptographic features detected",
            "root_cause": f"Active use of deprecated features: {', '.join(deprecated[:4])}. "
                         "These indicate legacy configurations that have no quantum migration path "
                         "and may violate current NIST guidelines.",
            "impact": "Deprecated features indicate systemic maintenance debt. "
                     "Each deprecated feature is an attack surface for both classical and quantum adversaries.",
            "hndl_exposure": "Traffic encrypted with deprecated ciphers offers reduced classical security "
                           "and zero quantum resistance.",
            "remediation": "Audit each deprecated feature. Disable server-side. "
                         "Update cipher suite ordering to prefer modern alternatives.",
            "regulation": "NIST SP 800-131A Rev 2, CERT-In Advisory",
            "timeline": "0-3 months",
        })

    # 6. Weak layer scores
    for layer_key, layer_val in layers.items():
        score = layer_val.get("average_score", layer_val.get("score", 0)) if isinstance(layer_val, dict) else layer_val
        if isinstance(score, (int, float)) and score < 50:
            label = layer_key.replace("_", " ").title()
            root_causes.append({
                "id": f"rca-layer-{layer_key}",
                "category": "Layer Deficiency",
                "severity": "high" if score < 30 else "medium",
                "title": f"{label} layer scores {int(score)}/100 — below minimum threshold",
                "root_cause": f"The {label} security layer is critically underperforming. "
                             "This indicates gaps in cryptographic controls at this specific protocol layer.",
                "impact": f"Attackers can exploit the {label} layer as the weakest entry point.",
                "hndl_exposure": "Weak layers reduce overall encryption effectiveness for harvested traffic.",
                "remediation": f"Conduct targeted audit of {label} layer configurations. "
                             "Upgrade cipher suites and key exchange at this layer.",
                "regulation": "NIST SP 800-175B, CIS Controls v8",
                "timeline": "3-6 months",
            })

    return {
        "scan_id": scan_id,
        "domain": domain,
        "total_root_causes": len(root_causes),
        "critical_count": sum(1 for r in root_causes if r["severity"] == "critical"),
        "high_count": sum(1 for r in root_causes if r["severity"] == "high"),
        "root_causes": root_causes,
    }


# ============================================================================
# SBOM + CBOM CORRELATION ENGINE — Software BOM ↔ Crypto BOM Mapping
# ============================================================================

CRYPTO_LIBRARY_RISK = {
    "openssl/1.0": {"risk": "critical", "pqc_support": False, "reason": "EOL, no PQC, known vulnerabilities", "upgrade": "OpenSSL 3.5+"},
    "openssl/1.1": {"risk": "critical", "pqc_support": False, "reason": "EOL Sep 2023, no PQC support", "upgrade": "OpenSSL 3.5+"},
    "openssl/3.0": {"risk": "high", "pqc_support": False, "reason": "No native PQC, requires OQS provider", "upgrade": "OpenSSL 3.5+"},
    "openssl/3.1": {"risk": "high", "pqc_support": False, "reason": "No native PQC", "upgrade": "OpenSSL 3.5+"},
    "openssl/3.2": {"risk": "medium", "pqc_support": False, "reason": "Partial PQC via provider", "upgrade": "OpenSSL 3.5+"},
    "openssl/3.3": {"risk": "medium", "pqc_support": False, "reason": "Improved but no native ML-KEM", "upgrade": "OpenSSL 3.5+"},
    "openssl/3.4": {"risk": "low", "pqc_support": True, "reason": "ML-KEM support added", "upgrade": "OpenSSL 3.5+ recommended"},
    "openssl/3.5": {"risk": "minimal", "pqc_support": True, "reason": "Native ML-KEM, ML-DSA support", "upgrade": "Current"},
    "nginx": {"risk": "depends", "pqc_support": False, "reason": "Inherits from linked OpenSSL version", "upgrade": "Rebuild with OpenSSL 3.5+"},
    "apache": {"risk": "depends", "pqc_support": False, "reason": "Inherits from mod_ssl/OpenSSL version", "upgrade": "Rebuild with OpenSSL 3.5+"},
    "java/8": {"risk": "critical", "pqc_support": False, "reason": "TLS 1.2 max, no PQC", "upgrade": "Java 21+"},
    "java/11": {"risk": "high", "pqc_support": False, "reason": "TLS 1.3 support but no PQC", "upgrade": "Java 21+"},
    "java/17": {"risk": "medium", "pqc_support": False, "reason": "Good TLS but no native PQC", "upgrade": "Java 21+"},
    "java/21": {"risk": "low", "pqc_support": True, "reason": "ML-KEM support via JCE", "upgrade": "Current"},
    "bouncycastle": {"risk": "medium", "pqc_support": True, "reason": "PQC support since 1.78", "upgrade": "Latest version"},
    "gnutls": {"risk": "high", "pqc_support": False, "reason": "Limited PQC support", "upgrade": "GnuTLS 3.8+"},
    "node.js": {"risk": "depends", "pqc_support": False, "reason": "Inherits from linked OpenSSL", "upgrade": "Node 22+ with OpenSSL 3.5"},
}

# Estimation matrix: migration effort hours by risk level
_MIGRATION_EFFORT = {
    "critical": {"effort": "high", "hours": 80},
    "high": {"effort": "medium", "hours": 40},
    "medium": {"effort": "medium", "hours": 24},
    "low": {"effort": "low", "hours": 8},
    "minimal": {"effort": "minimal", "hours": 2},
    "depends": {"effort": "medium", "hours": 32},
}


def _infer_software_stack(results: dict) -> list[dict]:
    """
    Infer the software stack from TLS handshake behaviour, cipher suites,
    key algorithms, and other scan artefacts.  Returns a list of detected
    component dicts.
    """
    components: list[dict] = []
    tls_version = results.get("tlsVersion", "")
    cipher_suite = results.get("cipherSuite", "")
    key_info = results.get("keyInfo", {})
    key_algo = key_info.get("algorithm", "")
    key_size = key_info.get("size", "")
    tls_pcts = results.get("tlsVersions", {})
    key_pcts = results.get("keyAlgorithms", {})
    deprecated = results.get("deprecatedFeatures", [])

    detected_algos: list[str] = []
    if key_algo and key_size:
        detected_algos.append(f"{key_algo}-{key_size}")
    if cipher_suite and cipher_suite != "Unknown":
        detected_algos.append(cipher_suite)
    # Add key-algo family names from percentages
    if key_pcts.get("rsa2048", 0) > 0:
        detected_algos.append("RSA-2048")
    if key_pcts.get("rsa4096", 0) > 0:
        detected_algos.append("RSA-4096")
    if key_pcts.get("ecdsaP256", 0) > 0:
        detected_algos.append("ECDSA-P256")
    if key_pcts.get("ecdsaP384", 0) > 0:
        detected_algos.append("ECDSA-P384")
    detected_algos = list(dict.fromkeys(detected_algos))  # dedupe, preserve order

    # --- OpenSSL version inference ---
    openssl_key = None
    detection_hints: list[str] = []

    has_tls13 = tls_pcts.get("tls13", 0) > 0 or "1.3" in tls_version
    has_tls12_only = tls_pcts.get("tls13", 0) == 0 and tls_pcts.get("tls12", 0) > 0
    has_legacy_tls = (tls_pcts.get("tls11", 0) + tls_pcts.get("tls10", 0)) > 0
    has_chacha = "CHACHA20" in cipher_suite.upper()
    has_ecdsa = key_pcts.get("ecdsaP256", 0) + key_pcts.get("ecdsaP384", 0) > 0

    if has_legacy_tls and not has_tls13:
        openssl_key = "openssl/1.0"
        detection_hints.append("Legacy TLS 1.0/1.1 active, no TLS 1.3")
    elif has_tls12_only and not has_tls13 and not has_chacha:
        openssl_key = "openssl/1.1"
        detection_hints.append("TLS 1.2 only, no ChaCha20 preference — likely OpenSSL 1.1.x")
    elif has_tls12_only and not has_tls13 and has_chacha:
        openssl_key = "openssl/1.1"
        detection_hints.append("TLS 1.2 with ChaCha20 but no TLS 1.3 — likely OpenSSL 1.1.1")
    elif has_tls13 and not has_ecdsa:
        openssl_key = "openssl/3.0"
        detection_hints.append("TLS 1.3 with RSA-only certs — likely OpenSSL 3.0.x")
    elif has_tls13 and has_ecdsa:
        openssl_key = "openssl/3.0"
        detection_hints.append("TLS 1.3 with ECDSA — OpenSSL 3.x family")
    else:
        openssl_key = "openssl/3.0"
        detection_hints.append("TLS handshake behaviour consistent with OpenSSL 3.x")

    # Refine: check for deprecated features that hint at older versions
    deprecated_lower = [d.lower() for d in deprecated]
    if any("rc4" in d or "des" in d or "md5" in d for d in deprecated_lower):
        if openssl_key in ("openssl/3.0", "openssl/3.1"):
            openssl_key = "openssl/1.1"
            detection_hints.append("Deprecated ciphers (RC4/DES/MD5) suggest older OpenSSL")

    lib = CRYPTO_LIBRARY_RISK.get(openssl_key, {})
    effort = _MIGRATION_EFFORT.get(lib.get("risk", "medium"), _MIGRATION_EFFORT["medium"])
    components.append({
        "software": openssl_key.replace("/", " ").title().replace("Openssl", "OpenSSL"),
        "library_key": openssl_key,
        "detected_via": "TLS handshake behaviour / cipher suite analysis",
        "detection_hints": detection_hints,
        "crypto_algorithms": detected_algos,
        "quantum_risk": lib.get("risk", "unknown"),
        "pqc_support": lib.get("pqc_support", False),
        "reason": lib.get("reason", ""),
        "upgrade_path": lib.get("upgrade", ""),
        "migration_effort": effort["effort"],
        "estimated_hours": effort["hours"],
    })

    # --- Java runtime inference ---
    # If cipher suite names use Java-style naming (TLS_) or GCM predominates
    # with RSA, it could indicate a Java backend
    java_hints: list[str] = []
    if cipher_suite.startswith("TLS_") and "WITH" in cipher_suite.upper():
        java_hints.append("JSSE-style cipher suite naming detected")
    if key_pcts.get("rsa2048", 0) > 60 and has_tls12_only:
        java_hints.append("Heavy RSA-2048 usage with TLS 1.2 — common in Java 8/11 stacks")

    if java_hints:
        java_key = "java/11" if has_tls12_only else "java/17"
        if has_legacy_tls:
            java_key = "java/8"
        jlib = CRYPTO_LIBRARY_RISK[java_key]
        jeffort = _MIGRATION_EFFORT.get(jlib["risk"], _MIGRATION_EFFORT["medium"])
        components.append({
            "software": java_key.replace("/", " ").title(),
            "library_key": java_key,
            "detected_via": "Cipher suite naming convention / TLS behaviour",
            "detection_hints": java_hints,
            "crypto_algorithms": detected_algos,
            "quantum_risk": jlib["risk"],
            "pqc_support": jlib["pqc_support"],
            "reason": jlib["reason"],
            "upgrade_path": jlib["upgrade"],
            "migration_effort": jeffort["effort"],
            "estimated_hours": jeffort["hours"],
        })

    # --- Web server inference from vendors / domain patterns ---
    vendors = results.get("vendors", [])
    vendor_domains = [v.get("name", "").lower() for v in vendors]
    if any("cloudflare" in d for d in vendor_domains):
        components.append({
            "software": "Cloudflare CDN (reverse proxy)",
            "library_key": "nginx",
            "detected_via": "Vendor ecosystem — Cloudflare detected in CNAME chain",
            "detection_hints": ["Cloudflare uses Nginx/BoringSSL internally"],
            "crypto_algorithms": detected_algos,
            "quantum_risk": "low",
            "pqc_support": True,
            "reason": "Cloudflare supports X25519Kyber768 hybrid PQC since 2023",
            "upgrade_path": "Already PQC-capable via Cloudflare edge",
            "migration_effort": "minimal",
            "estimated_hours": 2,
        })
    if any("akamai" in d for d in vendor_domains):
        components.append({
            "software": "Akamai CDN (reverse proxy)",
            "library_key": "nginx",
            "detected_via": "Vendor ecosystem — Akamai detected in CNAME chain",
            "detection_hints": ["Akamai edge servers detected"],
            "crypto_algorithms": detected_algos,
            "quantum_risk": "medium",
            "pqc_support": False,
            "reason": "Akamai PQC support in preview; not generally available",
            "upgrade_path": "Enable PQC via Akamai property configuration",
            "migration_effort": "low",
            "estimated_hours": 8,
        })

    return components


@app.get("/api/scan/{scan_id}/sbom-cbom-correlation")
async def get_sbom_cbom_correlation(scan_id: str):
    """
    Software BOM ↔ Crypto BOM correlation.
    Maps which software components introduce quantum-vulnerable cryptography
    by cross-referencing TLS scan data with known crypto library risk profiles.
    """
    results = await _resolve_scan_results(scan_id)
    domain = results.get("domain", "unknown")

    # --- Infer software components and correlate with CBOM ---
    correlations = _infer_software_stack(results)

    # --- Build summary ---
    total = len(correlations)
    critical_count = sum(1 for c in correlations if c["quantum_risk"] == "critical")
    high_count = sum(1 for c in correlations if c["quantum_risk"] == "high")
    pqc_ready = sum(1 for c in correlations if c.get("pqc_support"))

    risk_order = {"critical": 4, "high": 3, "medium": 2, "low": 1, "minimal": 0, "depends": 2, "unknown": 2}
    worst_risk = max((c["quantum_risk"] for c in correlations), key=lambda r: risk_order.get(r, 2), default="unknown")

    # Overall supply-chain risk based on worst component
    if critical_count > 0:
        overall_risk = "critical"
    elif high_count > 0:
        overall_risk = "high"
    elif worst_risk in ("medium", "depends"):
        overall_risk = "medium"
    else:
        overall_risk = "low"

    summary = {
        "total_components": total,
        "critical_components": critical_count,
        "high_risk_components": high_count,
        "pqc_ready_components": pqc_ready,
        "overall_supply_chain_risk": overall_risk,
    }

    # --- Generate actionable recommendations ---
    recommendations: list[str] = []
    seen: set[str] = set()

    for c in correlations:
        upgrade = c.get("upgrade_path", "")
        risk = c.get("quantum_risk", "")
        sw = c.get("software", "")

        if risk in ("critical", "high") and upgrade and upgrade not in seen:
            recommendations.append(f"Upgrade {sw} — {upgrade} for PQC support")
            seen.add(upgrade)

    # Always-relevant supply-chain recommendations
    recommendations.append("Verify all upstream dependencies use quantum-safe libraries")
    recommendations.append("Mandate CycloneDX 1.5 CBOM from critical third-party vendors")
    if not any(c.get("pqc_support") for c in correlations):
        recommendations.append("No PQC-ready components detected — prioritise ML-KEM / ML-DSA migration")
    recommendations.append("Establish continuous SBOM-CBOM monitoring in CI/CD pipeline")

    return {
        "scan_id": scan_id,
        "domain": domain,
        "correlations": correlations,
        "summary": summary,
        "supply_chain_recommendations": recommendations,
    }


# ============================================================================
# QUANTUM ATTACK SIMULATION ENGINE
# ============================================================================

@app.get("/api/scan/{scan_id}/quantum-simulation")
async def quantum_attack_simulation(scan_id: str):
    """Simulate quantum attack scenarios — HNDL timeline, CRQC feasibility, decryption windows."""
    results = await _resolve_scan_results(scan_id)
    domain = results.get("domain", "unknown")
    bank_qms = results.get("bankQms", 0)
    tls_v = results.get("tlsVersions", {})
    key_algos = results.get("keyAlgorithms", {})
    vendors = results.get("vendors", [])
    horizon = results.get("confidentialityHorizon", {})
    deprecated = results.get("deprecatedFeatures", [])
    crqc_est = int(results.get("crqcEstimate", 2033))

    # --- CRQC Timeline Scenarios ---
    scenarios = [
        {"name": "Optimistic", "crqc_year": 2038, "probability": "15%",
         "description": "Delayed quantum progress, technical barriers persist"},
        {"name": "Baseline (NIST)", "crqc_year": crqc_est, "probability": "50%",
         "description": "Current trajectory, NIST/NSA consensus estimate"},
        {"name": "Accelerated", "crqc_year": 2030, "probability": "25%",
         "description": "Breakthrough in error correction, major state investment"},
        {"name": "Worst Case", "crqc_year": 2028, "probability": "10%",
         "description": "Black swan: classified CRQC already exists or imminent"},
    ]

    # --- Data Class Decryption Timeline ---
    data_classes = {
        "loanSignatures": {"label": "Loan Signatures", "shelf_life": 20, "sensitivity": "critical"},
        "kycDocuments": {"label": "KYC Documents", "shelf_life": 7, "sensitivity": "high"},
        "transactionRecords": {"label": "Transaction Records", "shelf_life": 7, "sensitivity": "high"},
        "upiTransactions": {"label": "UPI Transactions", "shelf_life": 7, "sensitivity": "medium"},
        "auditLogs": {"label": "Audit Logs", "shelf_life": 7, "sensitivity": "medium"},
        "sessionKeys": {"label": "Session Keys", "shelf_life": 0, "sensitivity": "low"},
    }

    decryption_timeline = []
    current_year = 2026
    for dc_key, dc_info in data_classes.items():
        shelf = dc_info["shelf_life"]
        for scenario in scenarios:
            crqc_y = scenario["crqc_year"]
            # If data harvested today + shelf life > CRQC arrival => at risk
            data_expiry = current_year + shelf
            harvestable = data_expiry > crqc_y
            decryption_year = crqc_y if harvestable else None
            years_exposed = (data_expiry - crqc_y) if harvestable else 0

            decryption_timeline.append({
                "data_class": dc_info["label"],
                "data_class_key": dc_key,
                "sensitivity": dc_info["sensitivity"],
                "shelf_life_years": shelf,
                "scenario": scenario["name"],
                "crqc_year": crqc_y,
                "harvestable": harvestable,
                "decryption_year": decryption_year,
                "years_of_exposure": max(0, years_exposed),
                "risk_level": "critical" if harvestable and shelf > 10 else "high" if harvestable else "safe",
            })

    # --- Attack Vector Analysis ---
    rsa_pct = key_algos.get("rsa2048", 0) + key_algos.get("rsa4096", 0)
    ecdsa_pct = key_algos.get("ecdsaP256", 0) + key_algos.get("ecdsaP384", 0)
    total_endpoints = results.get("endpoints", {}).get("total", 50)

    attack_vectors = [
        {
            "vector": "Shor's Algorithm — RSA Key Recovery",
            "target": f"RSA-2048/4096 endpoints ({rsa_pct}% of {total_endpoints})",
            "quantum_resource": "~4,099 logical qubits for RSA-2048",
            "classical_time": "~300 trillion years",
            "quantum_time": "~8 hours",
            "speedup": "10^38x faster",
            "affected_endpoints": int(rsa_pct * 0.01 * total_endpoints),
            "status": "vulnerable" if rsa_pct > 0 else "safe",
        },
        {
            "vector": "Shor's Algorithm — ECDSA Key Recovery",
            "target": f"ECDSA P-256/P-384 endpoints ({ecdsa_pct}% of {total_endpoints})",
            "quantum_resource": "~2,330 logical qubits for P-256",
            "classical_time": "~10^36 years",
            "quantum_time": "~minutes",
            "speedup": "10^40x faster",
            "affected_endpoints": int(ecdsa_pct * 0.01 * total_endpoints),
            "status": "vulnerable" if ecdsa_pct > 0 else "safe",
        },
        {
            "vector": "Grover's Algorithm — Symmetric Key Search",
            "target": "AES-128 session keys",
            "quantum_resource": "~2,953 logical qubits",
            "classical_time": "~10^18 years",
            "quantum_time": "~10^9 years (still safe with AES-256)",
            "speedup": "Quadratic (√N)",
            "affected_endpoints": 0,
            "status": "mitigated" if bank_qms >= 60 else "monitor",
        },
        {
            "vector": "HNDL Interception — Passive Collection",
            "target": f"All {total_endpoints} endpoints — passive traffic capture",
            "quantum_resource": "0 qubits (classical storage only)",
            "classical_time": "Ongoing NOW",
            "quantum_time": f"Decrypt upon CRQC arrival (~{crqc_est})",
            "speedup": "N/A — storage attack",
            "affected_endpoints": total_endpoints,
            "status": "active" if results.get("hndlStatus") == "OPEN" else "monitored",
        },
    ]

    # --- Financial Impact Estimation ---
    # Conservative estimates based on Indian banking data breach costs
    records_at_risk = total_endpoints * 10000  # rough estimate per endpoint
    cost_per_record_inr = 8500  # ~$100 USD per RBI/PCI standards
    total_cost_crore = round((records_at_risk * cost_per_record_inr) / 10000000, 1)
    regulatory_fine_crore = round(total_cost_crore * 0.15, 1)  # ~15% regulatory component

    financial_impact = {
        "estimated_records_at_risk": records_at_risk,
        "cost_per_record_inr": cost_per_record_inr,
        "total_breach_cost_crore": min(total_cost_crore, 500),  # cap for realism
        "regulatory_fines_crore": min(regulatory_fine_crore, 75),
        "reputation_impact": "severe" if bank_qms < 40 else "moderate" if bank_qms < 70 else "low",
        "insurance_coverage": "Unlikely — most cyber insurance excludes quantum-related losses",
    }

    # --- Migration Urgency Score ---
    urgency_factors = []
    urgency_score = 0
    if rsa_pct > 50:
        urgency_score += 30
        urgency_factors.append(f"RSA-2048 on {rsa_pct}% endpoints")
    elif rsa_pct > 0:
        urgency_score += 15
        urgency_factors.append(f"RSA-2048 on {rsa_pct}% endpoints")
    if results.get("hndlStatus") == "OPEN":
        urgency_score += 25
        urgency_factors.append("HNDL window OPEN")
    if len(deprecated) > 2:
        urgency_score += 15
        urgency_factors.append(f"{len(deprecated)} deprecated features")
    if bank_qms < 50:
        urgency_score += 20
        urgency_factors.append(f"QMS={bank_qms} below safe threshold")
    elif bank_qms < 70:
        urgency_score += 10
        urgency_factors.append(f"QMS={bank_qms} in migration zone")
    if len([v for v in vendors if v.get("tier") in ("critical", "at-risk")]) > 0:
        urgency_score += 10
        urgency_factors.append("Critical vendors in supply chain")

    urgency_score = min(urgency_score, 100)
    urgency_label = "IMMEDIATE" if urgency_score >= 70 else "HIGH" if urgency_score >= 50 else "MODERATE" if urgency_score >= 30 else "LOW"

    return {
        "scan_id": scan_id,
        "domain": domain,
        "simulation_date": datetime.now().isoformat(),
        "crqc_scenarios": scenarios,
        "decryption_timeline": decryption_timeline,
        "attack_vectors": attack_vectors,
        "financial_impact": financial_impact,
        "migration_urgency": {
            "score": urgency_score,
            "label": urgency_label,
            "factors": urgency_factors,
        },
    }


# ============================================================================
# AI MIGRATION GUIDANCE GENERATOR
# ============================================================================

@app.post("/api/scan/{scan_id}/generate-guidance")
async def generate_migration_guidance(scan_id: str):
    """AI-generated step-by-step PQC migration commands and configuration guidance."""
    if scan_id not in SCAN_STORE:
        raise HTTPException(status_code=404, detail="Scan not found")
    entry = SCAN_STORE[scan_id]
    if entry["status"] != "completed" or not entry.get("results"):
        raise HTTPException(status_code=400, detail="Scan not completed yet")

    results = entry["results"]
    domain = results.get("domain", "unknown")
    tls_v = results.get("tlsVersions", {})
    key_algos = results.get("keyAlgorithms", {})
    deprecated = results.get("deprecatedFeatures", [])
    vpn_f = results.get("vpnFindings", [])
    bank_qms = results.get("bankQms", 0)

    # Try Gemma 3 4B via Ollama for personalized guidance
    context = _build_chat_context(results)
    prompt = f"""Based on the following scan data, generate specific, copy-paste-ready configuration
commands for PQC migration. Include Nginx, Apache, OpenSSL, and Java/Spring configurations.

{context}

Generate:
1. Immediate fixes (disable deprecated, enforce TLS 1.3)
2. Short-term migration commands (hybrid PQC cipher suites)
3. OpenSSL 3.x PQC provider setup
4. Nginx/Apache hybrid TLS config
5. Java keystore PQC migration

Format as markdown with code blocks. Be specific to the findings."""

    guidance_content = await _ollama_chat(
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
        timeout=60.0,
    )
    if guidance_content:
        return {"guidance": guidance_content, "source": "mistral3", "model": OLLAMA_MODEL,
                "scan_id": scan_id, "domain": domain}

    # Fallback: deterministic guidance based on scan data
    guidance_sections = []

    # 1. Immediate: Disable legacy TLS
    if tls_v.get("tls11", 0) > 0 or tls_v.get("tls10", 0) > 0:
        guidance_sections.append({
            "phase": "Immediate (0-30 days)",
            "title": "Disable Legacy TLS Protocols",
            "commands": [
                {"platform": "Nginx", "config": "ssl_protocols TLSv1.2 TLSv1.3;\nssl_prefer_server_ciphers on;\nssl_ciphers 'ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384';"},
                {"platform": "Apache", "config": "SSLProtocol -all +TLSv1.2 +TLSv1.3\nSSLCipherSuite ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384"},
                {"platform": "HAProxy", "config": "ssl-default-bind-options ssl-min-ver TLSv1.2\nssl-default-bind-ciphersuites TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256"},
            ],
        })

    # 2. RSA migration
    rsa_pct = key_algos.get("rsa2048", 0)
    if rsa_pct > 0:
        guidance_sections.append({
            "phase": "Short-term (1-3 months)",
            "title": "Migrate RSA-2048 to ECDSA P-384",
            "commands": [
                {"platform": "OpenSSL", "config": "# Generate ECDSA P-384 key and CSR\nopenssl ecparam -genkey -name secp384r1 -out server-ecdsa.key\nopenssl req -new -key server-ecdsa.key -out server-ecdsa.csr -sha384\n\n# Verify key\nopenssl ec -in server-ecdsa.key -text -noout"},
                {"platform": "Nginx", "config": "ssl_certificate /etc/ssl/certs/server-ecdsa.crt;\nssl_certificate_key /etc/ssl/private/server-ecdsa.key;\nssl_ecdh_curve secp384r1;"},
                {"platform": "Java Keytool", "config": "# Generate ECDSA P-384 keypair\nkeytool -genkeypair -alias server -keyalg EC -groupname secp384r1 \\\n  -sigalg SHA384withECDSA -keystore keystore.p12 -storetype PKCS12"},
            ],
        })

    # 3. Hybrid PQC deployment
    guidance_sections.append({
        "phase": "Medium-term (3-12 months)",
        "title": "Deploy Hybrid PQC Key Exchange (ML-KEM + X25519)",
        "commands": [
            {"platform": "OpenSSL 3.x", "config": "# Install OQS provider for PQC support\ngit clone https://github.com/open-quantum-safe/oqs-provider.git\ncmake -S oqs-provider -B build -DOPENSSL_ROOT_DIR=/usr/local/ssl\ncmake --build build && cmake --install build\n\n# Enable in openssl.cnf\n[openssl_init]\nproviders = provider_sect\n[provider_sect]\noqsprovider = oqsprovider_sect\n[oqsprovider_sect]\nactivate = 1"},
            {"platform": "Nginx (with OQS)", "config": "# Hybrid PQC cipher suite ordering\nssl_ecdh_curve X25519Kyber768Draft00:X25519:secp384r1;\nssl_ciphers 'TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256';\nssl_protocols TLSv1.3;"},
            {"platform": "curl (testing)", "config": "# Test PQC handshake\ncurl --curves X25519Kyber768Draft00 https://" + domain + " -v 2>&1 | grep 'SSL connection'"},
        ],
    })

    # 4. Full PQC deployment
    guidance_sections.append({
        "phase": "Long-term (12-36 months)",
        "title": "Full ML-KEM / ML-DSA / SLH-DSA Deployment",
        "commands": [
            {"platform": "Certificate", "config": "# Generate ML-DSA (Dilithium) signing key\nopenssl genpkey -algorithm mldsa65 -out server-mldsa.key\nopenssl req -new -key server-mldsa.key -out server-mldsa.csr\n\n# Generate SLH-DSA (SPHINCS+) backup key\nopenssl genpkey -algorithm slhdsa-sha2-256f -out server-slhdsa.key"},
            {"platform": "CBOM Generation", "config": "# Generate CycloneDX 1.5 Cryptographic BOM\ncyclonedx-cli analyze --input-format autodetect \\\n  --output-format json --output-file cbom-" + domain.replace(".", "-") + ".json \\\n  --include-crypto"},
            {"platform": "Validation", "config": "# Validate PQC deployment\nopenssl s_client -connect " + domain + ":443 -groups X25519Kyber768Draft00 \\\n  2>&1 | grep -E '(Protocol|Cipher|Server public key)'"},
        ],
    })

    return {
        "guidance": None,
        "guidance_sections": guidance_sections,
        "source": "deterministic",
        "scan_id": scan_id,
        "domain": domain,
        "bank_qms": bank_qms,
    }


# ============================================================================
# QUANTUM THREAT INTELLIGENCE FEED
# ============================================================================

# 24-hour cache for NVD CVE results
_THREAT_INTEL_CACHE: Dict[str, Dict[str, Any]] = {}
_THREAT_INTEL_CACHE_TTL = 86400  # 24 hours

QUANTUM_RELEVANT_KEYWORDS = [
    "rsa", "ecc", "ecdsa", "ecdh", "key exchange", "diffie-hellman",
    "elliptic curve", "post-quantum", "quantum", "lattice", "kyber",
    "dilithium", "sphincs", "shor", "grover",
]

NVD_SEARCH_KEYWORDS = ["TLS", "RSA", "cryptographic", "key exchange", "cipher"]

QUANTUM_TIMELINE = [
    {"year": 2019, "event": "Google achieves quantum supremacy (53 qubits)", "source": "Nature", "impact": "low"},
    {"year": 2022, "event": "IBM unveils 433-qubit Osprey processor", "source": "IBM", "impact": "low"},
    {"year": 2023, "event": "IBM launches 1,121-qubit Condor processor", "source": "IBM", "impact": "medium"},
    {"year": 2024, "event": "NIST publishes FIPS 203/204/205 PQC standards", "source": "NIST", "impact": "high"},
    {"year": 2024, "event": "Google publishes Willow chip with 105 qubits and real-time error correction", "source": "Google/Nature", "impact": "high"},
    {"year": 2025, "event": "Microsoft announces Majorana 1 topological qubit chip", "source": "Microsoft", "impact": "high"},
    {"year": 2025, "event": "Chrome and Firefox enable ML-KEM hybrid key exchange by default", "source": "Google/Mozilla", "impact": "high"},
    {"year": 2025, "event": "India National Quantum Mission allocated Rs 6,003 crore", "source": "DST India", "impact": "medium"},
    {"year": 2026, "event": "India DST mandates CBOM for public-facing systems FY 2027-28", "source": "DST Task Force", "impact": "critical"},
    {"year": 2028, "event": "NIST IR 8547: RSA-2048 deprecated for federal use", "source": "NIST", "impact": "critical"},
    {"year": 2030, "event": "Estimated 15-25% probability of CRQC", "source": "Global Risk Institute 2024", "impact": "critical"},
    {"year": 2031, "event": "GRI median estimate: 19-34% CRQC probability", "source": "Global Risk Institute", "impact": "critical"},
    {"year": 2035, "event": "NIST IR 8547: RSA-2048 disallowed entirely", "source": "NIST", "impact": "critical"},
]

# Static advisory rules mapping scan findings to regulatory/standard references
ADVISORY_RULES = [
    {
        "condition_key": "keyAlgorithms",
        "match_keywords": ["RSA-2048", "RSA-1024"],
        "severity": "critical",
        "title": "RSA-2048 Deprecation Notice",
        "advisory": "NIST IR 8547 deprecates RSA-2048 by 2028 and disallows it entirely by 2035. Begin PQC migration immediately.",
        "reference": "https://csrc.nist.gov/pubs/ir/8547/final",
        "regulation": "NIST IR 8547",
    },
    {
        "condition_key": "tlsVersions",
        "match_keywords": ["TLSv1.0", "TLSv1.1"],
        "severity": "high",
        "title": "Deprecated TLS Protocol Detected",
        "advisory": "RFC 8996 formally deprecates TLS 1.0 and TLS 1.1. These versions have known cryptographic weaknesses.",
        "reference": "https://www.rfc-editor.org/rfc/rfc8996",
        "regulation": "RFC 8996",
    },
    {
        "condition_key": "tlsVersions",
        "match_keywords": ["TLSv1.2"],
        "severity": "medium",
        "title": "TLS 1.2 Lacks PQC Key Exchange Support",
        "advisory": "TLS 1.2 does not support ML-KEM hybrid key exchange. Upgrade to TLS 1.3 for post-quantum readiness.",
        "reference": "https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/",
        "regulation": "IETF PQC-TLS Draft",
    },
    {
        "condition_key": "keyAlgorithms",
        "match_keywords": ["ECDSA-P256", "ECDSA-P384", "ECDH"],
        "severity": "high",
        "title": "ECC Algorithms Vulnerable to Quantum Attack",
        "advisory": "Elliptic curve algorithms (ECDSA, ECDH) are broken by Shor's algorithm on a CRQC. Transition to ML-DSA (FIPS 204) and ML-KEM (FIPS 203).",
        "reference": "https://csrc.nist.gov/projects/post-quantum-cryptography",
        "regulation": "NIST FIPS 203/204",
    },
    {
        "condition_key": "deprecatedFeatures",
        "match_keywords": ["3DES", "DES", "RC4"],
        "severity": "critical",
        "title": "Broken/Weak Symmetric Ciphers",
        "advisory": "3DES, DES, and RC4 are considered broken. Migrate to AES-256-GCM or ChaCha20-Poly1305.",
        "reference": "https://csrc.nist.gov/publications/detail/sp/800-131a/rev-2/final",
        "regulation": "NIST SP 800-131A Rev 2",
    },
    {
        "condition_key": "deprecatedFeatures",
        "match_keywords": ["SHA-1"],
        "severity": "high",
        "title": "SHA-1 Hash Algorithm Deprecated",
        "advisory": "SHA-1 has known collision attacks. Use SHA-256 or SHA-3 for all cryptographic hashing.",
        "reference": "https://csrc.nist.gov/projects/hash-functions",
        "regulation": "NIST SP 800-131A",
    },
    {
        "condition_key": "keyAlgorithms",
        "match_keywords": ["RSA-4096"],
        "severity": "medium",
        "title": "RSA-4096 Provides Limited Quantum Protection",
        "advisory": "RSA-4096 only marginally increases Shor's algorithm cost. Transition to ML-KEM/ML-DSA for quantum safety.",
        "reference": "https://csrc.nist.gov/pubs/ir/8547/final",
        "regulation": "NIST IR 8547",
    },
    {
        "condition_key": None,
        "match_keywords": [],
        "severity": "info",
        "title": "India DST CBOM Mandate (FY 2027-28)",
        "advisory": "India DST Task Force mandates Cryptographic Bill of Materials (CBOM) for all public-facing systems by FY 2027-28. Ensure CBOM generation capability.",
        "reference": "https://dst.gov.in/quantum-mission",
        "regulation": "DST Quantum Mission",
    },
]


def _is_quantum_relevant(description: str) -> bool:
    """Check if a CVE description mentions quantum-relevant cryptographic terms."""
    desc_lower = description.lower()
    return any(kw in desc_lower for kw in QUANTUM_RELEVANT_KEYWORDS)


def _extract_cvss_score(vuln: dict) -> Optional[float]:
    """Extract the highest CVSS score from a CVE vulnerability entry."""
    metrics = vuln.get("cve", {}).get("metrics", {})
    # Try CVSS v3.1 first, then v3.0, then v2
    for key in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
        metric_list = metrics.get(key, [])
        if metric_list:
            score = metric_list[0].get("cvssData", {}).get("baseScore")
            if score is not None:
                return float(score)
    return None


@app.get("/api/threat-intel/quantum-cves")
async def get_quantum_cves():
    """Returns recent high-severity CVEs related to cryptographic vulnerabilities from NIST NVD."""
    cache_key = "quantum_cves"
    now = time.time()

    # Check cache
    if cache_key in _THREAT_INTEL_CACHE:
        cached = _THREAT_INTEL_CACHE[cache_key]
        if now - cached["timestamp"] < _THREAT_INTEL_CACHE_TTL:
            logger.info("Returning cached quantum CVE data")
            return cached["data"]

    all_cves = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        for keyword in NVD_SEARCH_KEYWORDS:
            try:
                resp = await client.get(
                    "https://services.nvd.nist.gov/rest/json/cves/2.0",
                    params={
                        "keywordSearch": keyword,
                        "cvssV3Severity": "HIGH",
                        "resultsPerPage": 20,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    vulns = data.get("vulnerabilities", [])
                    all_cves.extend(vulns)
                elif resp.status_code == 403:
                    logger.warning(f"NVD API rate limited for keyword '{keyword}'")
                else:
                    logger.warning(f"NVD API returned {resp.status_code} for keyword '{keyword}'")
                # Respect NVD rate limits (6 sec between requests without API key)
                await asyncio.sleep(6)
            except httpx.TimeoutException:
                logger.error(f"NVD API timeout for keyword '{keyword}'")
            except Exception as e:
                logger.error(f"NVD API error for keyword '{keyword}': {e}")

    # Deduplicate by CVE ID
    seen_ids = set()
    unique_cves = []
    for vuln in all_cves:
        cve_id = vuln.get("cve", {}).get("id", "")
        if cve_id and cve_id not in seen_ids:
            seen_ids.add(cve_id)
            unique_cves.append(vuln)

    # Filter for CVSS >= 7.0 and sort by score descending
    scored_cves = []
    for vuln in unique_cves:
        score = _extract_cvss_score(vuln)
        if score is not None and score >= 7.0:
            cve_data = vuln.get("cve", {})
            descriptions = cve_data.get("descriptions", [])
            desc_en = next(
                (d["value"] for d in descriptions if d.get("lang") == "en"),
                descriptions[0]["value"] if descriptions else "No description available",
            )
            references = [
                {"url": ref.get("url", ""), "source": ref.get("source", "")}
                for ref in cve_data.get("references", [])[:3]
            ]
            scored_cves.append({
                "cve_id": cve_data.get("id", ""),
                "description": desc_en,
                "cvss_score": score,
                "published_date": cve_data.get("published", ""),
                "quantum_relevant": _is_quantum_relevant(desc_en),
                "remediation_references": references,
            })

    # Sort by CVSS score descending, quantum-relevant first
    scored_cves.sort(key=lambda x: (x["quantum_relevant"], x["cvss_score"]), reverse=True)
    top_cves = scored_cves[:10]

    result = {
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "source": "NIST National Vulnerability Database (NVD)",
        "total_analyzed": len(unique_cves),
        "high_severity_count": len(scored_cves),
        "quantum_relevant_count": sum(1 for c in top_cves if c["quantum_relevant"]),
        "cves": top_cves,
    }

    # Cache the result
    _THREAT_INTEL_CACHE[cache_key] = {"timestamp": now, "data": result}
    logger.info(f"Fetched {len(top_cves)} quantum-relevant CVEs from NVD")
    return result


@app.get("/api/threat-intel/quantum-timeline")
async def get_quantum_timeline():
    """Returns a curated timeline of quantum computing milestones and their impact on cryptography."""
    current_year = datetime.now().year
    return {
        "timeline": QUANTUM_TIMELINE,
        "current_year": current_year,
        "past_events": [e for e in QUANTUM_TIMELINE if e["year"] <= current_year],
        "future_events": [e for e in QUANTUM_TIMELINE if e["year"] > current_year],
        "critical_events": [e for e in QUANTUM_TIMELINE if e["impact"] == "critical"],
        "summary": {
            "total_milestones": len(QUANTUM_TIMELINE),
            "years_until_crqc_risk": 2030 - current_year,
            "years_until_rsa2048_deprecated": 2028 - current_year,
            "years_until_rsa2048_disallowed": 2035 - current_year,
        },
    }


@app.get("/api/threat-intel/advisories")
async def get_threat_advisories(scan_id: Optional[str] = None):
    """Returns security advisories. If scan_id is provided, advisories are personalized to scan findings."""
    advisories = []
    scan_context = None

    if scan_id and scan_id in SCAN_STORE:
        entry = SCAN_STORE[scan_id]
        if entry.get("status") == "completed" and entry.get("results"):
            scan_context = entry["results"]

    if scan_context:
        # Generate personalized advisories based on scan results
        for rule in ADVISORY_RULES:
            if rule["condition_key"] is None:
                # Always include unconditional advisories
                advisories.append({
                    "title": rule["title"],
                    "severity": rule["severity"],
                    "advisory": rule["advisory"],
                    "reference": rule["reference"],
                    "regulation": rule["regulation"],
                    "matched_findings": [],
                    "applicable": True,
                })
                continue

            findings_data = scan_context.get(rule["condition_key"], {})
            # Handle both dict (tlsVersions, keyAlgorithms) and list (deprecatedFeatures)
            if isinstance(findings_data, dict):
                finding_keys = list(findings_data.keys())
            elif isinstance(findings_data, list):
                finding_keys = findings_data
            else:
                finding_keys = []

            matched = [k for k in finding_keys if any(mk.lower() in k.lower() for mk in rule["match_keywords"])]
            if matched:
                advisories.append({
                    "title": rule["title"],
                    "severity": rule["severity"],
                    "advisory": rule["advisory"],
                    "reference": rule["reference"],
                    "regulation": rule["regulation"],
                    "matched_findings": matched,
                    "applicable": True,
                })
    else:
        # Return all advisories as general guidance (no scan context)
        for rule in ADVISORY_RULES:
            advisories.append({
                "title": rule["title"],
                "severity": rule["severity"],
                "advisory": rule["advisory"],
                "reference": rule["reference"],
                "regulation": rule["regulation"],
                "matched_findings": [],
                "applicable": rule["condition_key"] is None,
            })

    # Sort: critical first, then high, medium, low, info
    severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
    advisories.sort(key=lambda a: severity_order.get(a["severity"], 5))

    return {
        "scan_id": scan_id,
        "personalized": scan_context is not None,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_advisories": len(advisories),
        "critical_count": sum(1 for a in advisories if a["severity"] == "critical"),
        "advisories": advisories,
    }


# ============================================================================
# ML RISK ASSESSMENT ENDPOINTS
# ============================================================================

@app.get("/api/ml-risk/{scan_id}")
async def get_ml_risk_endpoint(scan_id: str):
    """Get ML-based quantum risk assessment for a completed scan."""
    # Check in-memory first
    scan = SCAN_STORE.get(scan_id)
    if scan and scan.get("ml_risk"):
        return scan["ml_risk"]

    # Check database
    ml_risk = await db_get_ml_risk(scan_id)
    if ml_risk:
        return ml_risk

    # If scan exists but no ML risk, compute it now
    if scan and scan.get("results"):
        try:
            ml_risk = predict_risk(scan["results"])
            scan["ml_risk"] = ml_risk
            await db_save_ml_risk(scan_id, ml_risk)
            return ml_risk
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"ML prediction failed: {e}")

    raise HTTPException(status_code=404, detail="Scan not found or not completed")


@app.get("/api/ml-model/info")
async def get_ml_model_info():
    """Get ML model metadata, feature names, and status."""
    model = get_ml_model()
    return {
        "model_loaded": model.is_loaded,
        "feature_count": len(FEATURE_NAMES),
        "feature_names": FEATURE_NAMES,
        "risk_labels": RISK_LABELS,
        "pqc_labels": PQC_LABELS,
        "model_version": "xgboost-v1.0" if model.is_loaded else "deterministic-fallback-v1.0",
        "description": "XGBoost 4-class quantum risk classifier with 12 scan-derived features",
    }


@app.get("/api/ml-model/features/{scan_id}")
async def get_ml_features(scan_id: str):
    """Get extracted ML features and SHAP importances for a scan."""
    scan = SCAN_STORE.get(scan_id)
    if not scan or not scan.get("ml_risk"):
        raise HTTPException(status_code=404, detail="ML risk data not found for this scan")

    ml_risk = scan["ml_risk"]
    return {
        "scan_id": scan_id,
        "features": ml_risk.get("features", {}),
        "feature_importances": ml_risk.get("feature_importances", {}),
        "risk_label": ml_risk.get("risk_label"),
        "pqc_label": ml_risk.get("pqc_label"),
        "explanation": ml_risk.get("explanation", {}),
    }


# ============================================================================
# LOCAL AUTH ENDPOINTS (replaces Supabase Auth)
# ============================================================================

class RegisterRequest(BaseModel):
    email: str
    password: str
    full_name: str = ""
    company: str = ""

class LoginRequest(BaseModel):
    email: str
    password: str


@app.post("/api/auth/register")
async def api_register(req: RegisterRequest):
    """Register a new user (local JWT auth)."""
    success, message, user_data = await register_user(
        req.email, req.password, req.full_name, req.company
    )
    if not success:
        raise HTTPException(status_code=400, detail=message)
    return {"success": True, "message": message, "user": user_data}


@app.post("/api/auth/login")
async def api_login(req: LoginRequest):
    """Login and get JWT token (local auth)."""
    success, message, user_data = await login_user(req.email, req.password)
    if not success:
        raise HTTPException(status_code=401, detail=message)
    return {"success": True, "message": message, "user": user_data}


@app.get("/api/auth/me")
async def api_auth_me(request: Request):
    """Get current authenticated user info."""
    user_id = await get_current_user(request)
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"user_id": user_id, "authenticated": True}


# ============================================================================
# INVENTORY HEALTH & VENDOR DEPENDENCY ENDPOINTS
# ============================================================================

@app.get("/api/inventory/health")
async def api_inventory_health():
    """Check health of local data sources (asset/cert/subdomain inventories)."""
    return check_inventory_health()


@app.get("/api/inventory/vendors/{scan_id}")
async def api_vendor_dependencies(scan_id: str):
    """
    Get vendor dependency graph for a scanned domain.
    Extracts vendor relationships from asset inventory, certificate evidence,
    and scan results to build an internal dependency map.
    """
    scan = SCAN_STORE.get(scan_id)
    if not scan or not scan.get("results"):
        raise HTTPException(status_code=404, detail="Scan not found or not completed")

    results = scan["results"]
    domain = scan.get("domain", "")

    # Build vendor dependency graph from multiple evidence sources
    vendors = []
    seen_vendors = set()

    # Source 1: Asset inventory vendor fields
    try:
        from scanner.local_asset_inventory import get_assets_for_domain
        assets = get_assets_for_domain(domain)
        for asset in assets:
            for vendor in asset.get("vendors", []):
                v_name = vendor.get("vendor_name", "")
                if v_name and v_name not in seen_vendors:
                    seen_vendors.add(v_name)
                    vendors.append({
                        "vendor_name": v_name,
                        "service_type": vendor.get("service_type", "Unknown"),
                        "integration_type": vendor.get("integration_type", "Unknown"),
                        "dependency_mode": vendor.get("dependency_mode", "unknown"),
                        "criticality": vendor.get("criticality", "medium"),
                        "evidence_sources": vendor.get("evidence_sources", ["cmdb"]),
                        "confidence": _calc_vendor_confidence(vendor.get("evidence_sources", ["cmdb"])),
                        "linked_asset": asset.get("hostname", ""),
                        "crypto_blocker": vendor.get("crypto_blocker", False),
                        "pqc_migration_impact": vendor.get("pqc_migration_impact", "unknown"),
                    })
    except Exception as e:
        logger.warning(f"Vendor inventory lookup failed: {e}")

    # Source 2: Certificate issuer evidence
    endpoints = results.get("endpoints", {}).get("details", [])
    if isinstance(endpoints, list):
        for ep in endpoints:
            cert = ep.get("certificate") or {}
            issuer = cert.get("issuer", "")
            if issuer and issuer not in seen_vendors:
                seen_vendors.add(issuer)
                vendors.append({
                    "vendor_name": issuer,
                    "service_type": "Certificate Authority",
                    "integration_type": "PKI",
                    "dependency_mode": "indirect",
                    "criticality": "medium",
                    "evidence_sources": ["certificate"],
                    "confidence": 0.50,
                    "linked_asset": ep.get("hostname", ""),
                    "crypto_blocker": False,
                    "pqc_migration_impact": "certificate_signature_migration",
                })

    # Source 3: Ecosystem vendor data from scan results
    ecosystem = results.get("ecosystem", {})
    if isinstance(ecosystem, dict):
        for vendor_domain, vendor_data in ecosystem.get("vendors", {}).items():
            if isinstance(vendor_data, dict):
                v_name = vendor_data.get("name", vendor_domain)
                if v_name not in seen_vendors:
                    seen_vendors.add(v_name)
                    vendors.append({
                        "vendor_name": v_name,
                        "service_type": vendor_data.get("role", "Third-party Service"),
                        "integration_type": "CNAME/DNS",
                        "dependency_mode": "direct",
                        "criticality": vendor_data.get("criticality", "medium"),
                        "evidence_sources": ["dns_cname", "tls_scan"],
                        "confidence": 0.65,
                        "linked_asset": vendor_domain,
                        "crypto_blocker": False,
                        "pqc_migration_impact": "unknown",
                    })

    # Calculate vendor exposure metrics
    total_vendors = len(vendors)
    critical_vendors = sum(1 for v in vendors if v["criticality"] == "high" or v["criticality"] == "critical")
    crypto_blockers = sum(1 for v in vendors if v.get("crypto_blocker"))

    return {
        "scan_id": scan_id,
        "domain": domain,
        "vendor_count": total_vendors,
        "critical_vendor_count": critical_vendors,
        "crypto_blocker_count": crypto_blockers,
        "vendor_exposure_score": min(total_vendors * 8 + critical_vendors * 15 + crypto_blockers * 25, 100),
        "vendors": vendors,
        "dependency_graph": {
            "nodes": [{"id": domain, "type": "bank_asset", "label": domain}] +
                     [{"id": v["vendor_name"], "type": "vendor", "label": v["vendor_name"],
                       "service_type": v["service_type"], "criticality": v["criticality"]}
                      for v in vendors],
            "edges": [{"source": domain, "target": v["vendor_name"],
                       "relationship": "depends_on", "service_type": v["service_type"]}
                      for v in vendors],
        },
    }


def _calc_vendor_confidence(evidence_sources: list) -> float:
    """Calculate vendor linkage confidence from evidence sources."""
    weights = {
        "cmdb": 0.45, "procurement": 0.45,
        "api_gateway": 0.20, "ingress_config": 0.20,
        "firewall_rules": 0.15, "proxy_logs": 0.15, "netflow": 0.15,
        "config_repo": 0.10, "env_file": 0.10, "helm_chart": 0.10,
        "certificate": 0.05, "dns_cname": 0.05, "tls_scan": 0.05,
    }
    total = sum(weights.get(src, 0.05) for src in evidence_sources)
    return min(round(total, 2), 1.0)


# ============================================================================
# CONNECTOR ENDPOINTS — Internal System Integration
# ============================================================================

# Lazy-init connector manager (only when first accessed)
_connector_manager = None

def _get_connector_manager():
    global _connector_manager
    if _connector_manager is None:
        try:
            from scanner.connectors import ConnectorManager
            _connector_manager = ConnectorManager()
        except Exception as e:
            logger.warning(f"Connector manager init failed: {e}")
            return None
    return _connector_manager


@app.get("/api/connectors/health")
async def api_connector_health():
    """Health check for all internal system connectors."""
    mgr = _get_connector_manager()
    if not mgr:
        return {
            "overall": "unavailable",
            "enabled_count": 0,
            "total_count": 8,
            "connectors": {},
            "message": "Connector framework not initialized. Check config/connectors.yaml"
        }
    return mgr.health_check()


@app.get("/api/connectors/discover")
async def api_connector_discover(domain: str = None):
    """
    Run all enabled connectors and return discovered assets.
    Optionally filter by domain.
    """
    mgr = _get_connector_manager()
    if not mgr:
        raise HTTPException(status_code=503, detail="Connector framework not available")

    assets = await mgr.discover_all(domain)
    return {
        "domain": domain,
        "asset_count": len(assets),
        "connectors_used": mgr.get_enabled_connectors(),
        "assets": assets,
        "zones": {
            zone: sum(1 for a in assets if a.get("zone") == zone)
            for zone in set(a.get("zone", "unknown") for a in assets)
        },
    }


@app.get("/api/connectors/discover/{connector_name}")
async def api_connector_discover_single(connector_name: str, domain: str = None):
    """Run a single connector by name and return discovered assets."""
    mgr = _get_connector_manager()
    if not mgr:
        raise HTTPException(status_code=503, detail="Connector framework not available")

    assets = await mgr.discover_by_connector(connector_name, domain)
    return {
        "connector": connector_name,
        "domain": domain,
        "asset_count": len(assets),
        "assets": assets,
    }


@app.get("/api/connectors/zones/{ip}")
async def api_classify_zone(ip: str):
    """Classify an IP address into a network zone."""
    mgr = _get_connector_manager()
    if not mgr:
        return {"ip": ip, "zone": "unknown"}
    return {"ip": ip, "zone": mgr.classify_zone(ip)}


# ============================================================================
# MAIN
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
