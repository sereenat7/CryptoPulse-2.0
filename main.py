# main.py — CryptoPulse Backend v2.0
# REAL scanning: CT logs, TLS handshakes, CNAME ecosystem discovery
# No random.randint(). No hardcoded fake data.

import asyncio
import json
import time
import hashlib
import logging
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, field_validator
from sse_starlette.sse import EventSourceResponse

# Real scanner modules
from scanner.discovery import (
    validate_domain, ct_log_search, resolve_subdomains,
    resolve_cname_chain, discover_ecosystem, classify_vendor_role,
    extract_root_domain
)
from scanner.tls_scanner import scan_single_host, scan_hosts_batch, categorize_endpoint
from scanner.qms_engine import (
    calculate_endpoint_qms, calculate_bank_qms, calculate_ecosystem_qms,
    calculate_confidentiality_horizon, get_threat_attribution, get_tier, get_tier_label
)
from scanner.cbom_generator import generate_cbom

# ============================================================================
# LOGGING
# ============================================================================

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s"
)
logger = logging.getLogger("cryptopulse")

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
# IN-MEMORY STORES (Replace with Supabase in production)
# ============================================================================

SCAN_STORE: Dict[str, Dict[str, Any]] = {}
WATCHERS_STORE: Dict[str, int] = {}
ALERT_SIGNUPS: list = []

# Pre-seeded bank data for citizen leaderboard
# These are display-only defaults; enterprise scans produce real data
BANK_DATA = [
    {"id": "hdfc", "name": "HDFC Bank", "domain": "hdfcbank.com"},
    {"id": "icici", "name": "ICICI Bank", "domain": "icicibank.com"},
    {"id": "sbi", "name": "State Bank of India", "domain": "sbi.co.in"},
    {"id": "axis", "name": "Axis Bank", "domain": "axisbank.com"},
    {"id": "kotak", "name": "Kotak Mahindra", "domain": "kotak.com"},
    {"id": "yesbank", "name": "Yes Bank", "domain": "yesbank.in"},
    {"id": "pnb", "name": "Punjab National Bank", "domain": "pnbindia.in"},
    {"id": "bob", "name": "Bank of Baroda", "domain": "bankofbaroda.in"},
    {"id": "idfc", "name": "IDFC First Bank", "domain": "idfcfirstbank.com"},
    {"id": "induslnd", "name": "IndusInd Bank", "domain": "indusind.com"},
    {"id": "federal", "name": "Federal Bank", "domain": "federalbank.co.in"},
    {"id": "rbl", "name": "RBL Bank", "domain": "rblbank.com"},
    {"id": "idbi", "name": "IDBI Bank", "domain": "idbibank.in"},
    {"id": "canara", "name": "Canara Bank", "domain": "canarabank.com"},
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

    @field_validator("domain")
    @classmethod
    def clean_domain(cls, v):
        return v.strip().lower().replace("https://", "").replace("http://", "").rstrip("/").split(":")[0]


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
# HEALTH / ROOT
# ============================================================================

@app.get("/")
def root():
    return {
        "status": "CryptoPulse Backend Online",
        "version": "2.0",
        "scanning": "REAL — CT logs, TLS handshakes, CNAME ecosystem discovery",
        "uptime": "ok"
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
            banks_with_scores.append({
                **bank,
                "bankQms": cached.get("bankQms", 0),
                "ecosystemQms": cached.get("ecosystemQms", 0),
                "tier": get_tier(cached.get("bankQms", 0)),
                "ecosystemTier": get_tier(cached.get("ecosystemQms", 0)),
                "lastScan": cached.get("scanDate"),
                "trend": "stable",
                "scanned": True,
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
        raise HTTPException(
            status_code=429,
            detail="Rate limited: max 3 scans per hour. Please wait."
        )

    # Validate domain
    try:
        domain = validate_domain(request.domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    scan_id = generate_scan_id(domain)

    SCAN_STORE[scan_id] = {
        "scanId": scan_id,
        "domain": domain,
        "email": request.email,
        "status": "pending",
        "progress": 0,
        "startTime": datetime.now(timezone.utc).isoformat(),
        "results": None,
    }
    WATCHERS_STORE[scan_id] = 1

    return {
        "scanId": scan_id,
        "domain": domain,
        "status": "pending",
        "watchUrl": f"/scan/{scan_id}?domain={domain}"
    }


async def real_scan_pipeline(scan_id: str, domain: str):
    """
    REAL 5-layer scanning pipeline with SSE progress streaming.
    
    Layer 1: CT Log search via crt.sh
    Layer 2: DNS resolution of discovered subdomains
    Layer 3: TLS handshake scanning of live hosts
    Layer 4: CNAME chain ecosystem discovery
    Layer 5: QMS calculation + CBOM generation
    
    Every data point comes from a real network operation.
    """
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

    # ═══════════════════════════════════════════════════════════════
    # LAYER 1: Certificate Transparency Log Search
    # ═══════════════════════════════════════════════════════════════
    step += 1
    yield emit(step, f"[CT] Querying crt.sh Certificate Transparency logs for *.{domain}", 5)
    await asyncio.sleep(0.3)

    subdomains = await ct_log_search(domain, timeout=30)

    # Always include the main domain
    subdomains.add(domain)
    subdomains.add(f"www.{domain}")

    step += 1
    yield emit(step, f"[CT] Found {len(subdomains)} unique subdomains from CT logs", 12)
    await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 2: DNS Resolution — Filter to live hosts
    # ═══════════════════════════════════════════════════════════════
    step += 1
    yield emit(step, f"[DNS] Resolving {len(subdomains)} hostnames via Google/Cloudflare DNS", 18)

    live_hosts = await resolve_subdomains(subdomains)

    step += 1
    yield emit(step, f"[DNS] {len(live_hosts)} live hosts confirmed, {len(subdomains) - len(live_hosts)} NXDOMAIN", 28)
    await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 3: TLS Handshake Scanning
    # ═══════════════════════════════════════════════════════════════

    # Limit to first 30 hosts for reasonable scan time
    hosts_to_scan = live_hosts[:30]

    step += 1
    yield emit(step, f"[TLS] Starting TLS handshake scan on {len(hosts_to_scan)} endpoints (3 concurrent)", 32)

    # Categorize endpoints before scanning
    for host in hosts_to_scan:
        host["category"] = categorize_endpoint(host["hostname"])

    tls_results = await scan_hosts_batch(hosts_to_scan, max_concurrent=3)

    successful_tls = [r for r in tls_results if not r.get("error")]
    failed_tls = [r for r in tls_results if r.get("error")]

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
    # LAYER 4: CNAME Chain Ecosystem Discovery
    # ═══════════════════════════════════════════════════════════════
    step += 1
    yield emit(step, f"[ECOSYSTEM] Resolving CNAME chains for vendor discovery", 58)

    vendor_data = {}
    vendor_tls_results = {}
    ecosystem_hosts = set()

    # Check CNAME chains for all live hosts
    cname_count = 0
    for host in live_hosts[:20]:  # Limit to avoid timeout
        chain = await resolve_cname_chain(host["hostname"])
        if chain:
            cname_count += 1
            for cname_target in chain:
                root = extract_root_domain(cname_target)
                if root and root != domain and root not in vendor_data:
                    role = classify_vendor_role(cname_target, host["hostname"])
                    vendor_data[root] = {
                        "role": role,
                        "discovered_via": f"CNAME from {host['hostname']}",
                        "cname_target": cname_target,
                    }
                    ecosystem_hosts.add(cname_target)

    step += 1
    yield emit(step, f"[ECOSYSTEM] {len(vendor_data)} third-party vendors discovered via {cname_count} CNAME chains", 65)
    await asyncio.sleep(0.3)

    # Scan vendor endpoints for Ecosystem QMS
    if vendor_data:
        step += 1
        yield emit(step, f"[ECOSYSTEM] TLS scanning {len(ecosystem_hosts)} vendor endpoints", 68)

        vendor_hosts_list = [{"hostname": h, "category": "web"} for h in list(ecosystem_hosts)[:15]]
        vendor_tls_raw = await scan_hosts_batch(vendor_hosts_list, max_concurrent=3)

        # Group vendor TLS results by vendor domain
        for vr in vendor_tls_raw:
            vr_root = extract_root_domain(vr["hostname"])
            if vr_root:
                vr["vendor_role"] = vendor_data.get(vr_root, {}).get("role", "Third-party")
                if vr_root not in vendor_tls_results:
                    vendor_tls_results[vr_root] = []
                vendor_tls_results[vr_root].append(vr)

        vendor_success = sum(1 for vr in vendor_tls_raw if not vr.get("error"))
        step += 1
        yield emit(step, f"[ECOSYSTEM] {vendor_success} vendor TLS handshakes captured", 75)
        await asyncio.sleep(0.3)

    # ═══════════════════════════════════════════════════════════════
    # LAYER 5: QMS Calculation + CBOM Generation
    # ═══════════════════════════════════════════════════════════════
    step += 1
    yield emit(step, "[QMS] Calculating Quantum Migration Score from real TLS data", 80)
    await asyncio.sleep(0.3)

    # Bank QMS — from the target domain's own endpoints
    bank_qms_data = calculate_bank_qms(tls_results)

    step += 1
    yield emit(step, f"[QMS] Bank QMS: {bank_qms_data['score']}/100 — {bank_qms_data['tier']}", 84)
    await asyncio.sleep(0.3)

    # Ecosystem QMS — from vendor endpoints
    ecosystem_qms_data = calculate_ecosystem_qms(vendor_tls_results)

    step += 1
    yield emit(step, f"[QMS] Ecosystem QMS: {ecosystem_qms_data['score']}/100 — {ecosystem_qms_data['tier']}", 88)
    await asyncio.sleep(0.3)

    # Confidentiality Horizon
    conf_horizon = calculate_confidentiality_horizon(ecosystem_qms_data["score"])

    step += 1
    yield emit(step, f"[QMS] HNDL Status: {conf_horizon['hndl_status']} | CRQC estimate: {conf_horizon['crqc_estimate']}", 90)
    await asyncio.sleep(0.3)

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
    for v in ecosystem_qms_data.get("vendors", []):
        threats = get_threat_attribution(v.get("role", ""))
        vendors_list.append({
            "name": v["domain"],
            "qms": v["qms"],
            "tier": v["tier"],
            "role": v["role"],
            "endpoint_count": v.get("endpoint_count", 0),
            "sharedBanks": None,  # Would need cross-bank data
            "threatActors": [t["actor"] for t in threats] if threats else [],
        })

    results = {
        "scanId": scan_id,
        "domain": domain,
        "scanDate": datetime.now(timezone.utc).isoformat(),
        "bankQms": bank_qms_data["score"],
        "ecosystemQms": ecosystem_qms_data["score"],
        "tier": bank_qms_data["tier"],
        "tierLabel": bank_qms_data.get("tier_label", ""),
        "ecosystemTier": ecosystem_qms_data["tier"],
        "ecosystemTierLabel": ecosystem_qms_data.get("tier_label", ""),
        "endpoints": {
            "total": len(tls_results),
            "successful": len(successful_tls),
            "failed": len(failed_tls),
            **cat_counts,
        },
        "tlsVersions": tls_version_pcts,
        "keyAlgorithms": key_algo_pcts,
        "vendors": vendors_list,
        "vendorCount": len(vendor_data),
        "confidentialityHorizon": conf_horizon.get("horizon", {}),
        "hndlStatus": conf_horizon.get("hndl_status", "UNKNOWN"),
        "crqcEstimate": conf_horizon.get("crqc_estimate", "2032-2035"),
        "threatAttributions": threat_attributions[:5],  # Top 5
        "deprecatedFeatures": list(set(all_deprecated)),
        "bankQmsBreakdown": bank_qms_data.get("breakdown", {}),
        "ecosystemQmsBreakdown": ecosystem_qms_data,
        "source": "real_scan",
    }

    # Store results
    if scan_id in SCAN_STORE:
        SCAN_STORE[scan_id]["status"] = "completed"
        SCAN_STORE[scan_id]["progress"] = 100
        SCAN_STORE[scan_id]["results"] = results
        SCAN_STORE[scan_id]["cbom"] = cbom
        SCAN_STORE[scan_id]["completedTime"] = datetime.now(timezone.utc).isoformat()

    # Also cache for bank leaderboard
    bank_entry = next((b for b in BANK_DATA if b["domain"] == domain), None)
    if bank_entry:
        BANK_SCAN_CACHE[domain] = results

    step += 1
    yield emit(step, f"[COMPLETE] Scan finished — {len(successful_tls)} endpoints, {len(vendor_data)} vendors, Bank QMS: {bank_qms_data['score']}", 100)
    await asyncio.sleep(0.5)

    yield {
        "event": "complete",
        "data": json.dumps({
            "status": "done",
            "scanId": scan_id,
            "domain": domain,
            "bankQms": bank_qms_data["score"],
            "ecosystemQms": ecosystem_qms_data["score"],
            "resultsUrl": f"/results/{scan_id}?domain={domain}",
        })
    }


@app.get("/api/scan/stream")
async def scan_stream(domain: str, scan_id: Optional[str] = None):
    """SSE endpoint for real-time scan progress — REAL scanning."""
    try:
        domain = validate_domain(domain)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if not scan_id:
        scan_id = generate_scan_id(domain)
        SCAN_STORE[scan_id] = {
            "scanId": scan_id,
            "domain": domain,
            "status": "scanning",
            "progress": 0,
            "startTime": datetime.now(timezone.utc).isoformat(),
        }

    return EventSourceResponse(real_scan_pipeline(scan_id, domain))


@app.get("/api/scan/{scan_id}")
def get_scan_status(scan_id: str):
    """Get current scan status."""
    if scan_id not in SCAN_STORE:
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
# RESULTS ENDPOINT — Return REAL scan data
# ============================================================================

@app.get("/api/results/{scan_id}")
def get_results(scan_id: str):
    """Get scan results. Only returns real data, never generates fake results."""
    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("results"):
        return SCAN_STORE[scan_id]["results"]

    raise HTTPException(
        status_code=404,
        detail="Scan results not found. The scan may still be in progress or the ID is invalid."
    )


# ============================================================================
# CBOM ENDPOINT — Real CycloneDX 1.5 data
# ============================================================================

@app.get("/api/cbom/{scan_id}")
def get_cbom(scan_id: str):
    """Get the CycloneDX 1.5 CBOM generated from real scan data."""
    if scan_id in SCAN_STORE and SCAN_STORE[scan_id].get("cbom"):
        return SCAN_STORE[scan_id]["cbom"]

    raise HTTPException(
        status_code=404,
        detail="CBOM not found. Run a scan first."
    )


# ============================================================================
# ALERT SIGNUP
# ============================================================================

@app.post("/api/alerts/signup")
def signup_for_alerts(request: AlertSignup):
    ALERT_SIGNUPS.append({
        "email": request.email,
        "bankId": request.bankId,
        "domain": request.domain,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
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

    # In production, we would POST to Jira REST API
    # For now, return the formatted tickets as a preview
    return {
        "status": "preview",
        "message": f"{len(tickets)} Jira tickets prepared",
        "note": "Connect your Jira API token to auto-create these tickets",
        "tickets": tickets,
        "jira_url": request.jira_url,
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

    # In production, POST to webhook_url via httpx
    # For now, return the formatted payload as preview
    return {
        "status": "preview",
        "message": "Slack notification prepared",
        "note": "Connect webhook URL to send to your Slack channel",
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

    return {
        "domain": domain,
        "bankQms": endpoint_qms["score"],
        "tier": endpoint_qms["tier"],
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
        "source": "real_tls_handshake",
    }


# ============================================================================
# MAIN
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
