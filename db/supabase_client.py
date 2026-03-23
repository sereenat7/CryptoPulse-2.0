"""
Supabase Database Client for CryptoPulse.
Wraps Supabase Python client for scan storage, user management, and bank data.
Falls back to in-memory stores when Supabase is not configured.
"""

import os
import json
import logging
from typing import Optional, Dict, Any, List
from datetime import datetime, timezone

logger = logging.getLogger("cryptopulse.db")

# ── Supabase Client Setup ────────────────────────────────────
SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")  # Use service key for backend

_client = None


def get_client():
    """Get or initialize the Supabase client. Returns None if not configured."""
    global _client
    if _client is not None:
        return _client
    if not SUPABASE_URL or not SUPABASE_KEY:
        logger.info("Supabase not configured — using in-memory storage")
        return None
    try:
        from supabase import create_client
        _client = create_client(SUPABASE_URL, SUPABASE_KEY)
        logger.info("Supabase client initialized")
        return _client
    except Exception as e:
        logger.warning(f"Failed to initialize Supabase: {e}")
        return None


def is_configured() -> bool:
    return bool(SUPABASE_URL and SUPABASE_KEY)


# ── Scan Operations ──────────────────────────────────────────

async def save_scan(scan_id: str, data: dict) -> bool:
    """Save or update a scan record."""
    client = get_client()
    if not client:
        return False
    try:
        record = {
            "id": scan_id,
            "domain": data.get("domain", ""),
            "user_id": data.get("user_id"),
            "email": data.get("email"),
            "status": data.get("status", "pending"),
            "progress": data.get("progress", 0),
            "start_time": data.get("startTime"),
            "completed_time": data.get("completedTime"),
            "results": json.dumps(data.get("results")) if data.get("results") else None,
            "cbom": json.dumps(data.get("cbom")) if data.get("cbom") else None,
        }
        client.table("scans").upsert(record).execute()
        return True
    except Exception as e:
        logger.error(f"Failed to save scan {scan_id}: {e}")
        return False


async def get_scan(scan_id: str) -> Optional[dict]:
    """Get a scan by ID."""
    client = get_client()
    if not client:
        return None
    try:
        resp = client.table("scans").select("*").eq("id", scan_id).single().execute()
        if resp.data:
            row = resp.data
            # Parse JSON fields
            if row.get("results") and isinstance(row["results"], str):
                row["results"] = json.loads(row["results"])
            if row.get("cbom") and isinstance(row["cbom"], str):
                row["cbom"] = json.loads(row["cbom"])
            return {
                "scanId": row["id"],
                "domain": row["domain"],
                "email": row.get("email"),
                "status": row["status"],
                "progress": row.get("progress", 0),
                "startTime": row.get("start_time"),
                "completedTime": row.get("completed_time"),
                "results": row.get("results"),
                "cbom": row.get("cbom"),
            }
        return None
    except Exception as e:
        logger.error(f"Failed to get scan {scan_id}: {e}")
        return None


async def list_user_scans(user_id: str) -> List[dict]:
    """List all scans for a user."""
    client = get_client()
    if not client:
        return []
    try:
        resp = (
            client.table("scans")
            .select("id, domain, status, progress, start_time, completed_time, results")
            .eq("user_id", user_id)
            .order("start_time", desc=True)
            .limit(50)
            .execute()
        )
        return resp.data or []
    except Exception as e:
        logger.error(f"Failed to list scans for user {user_id}: {e}")
        return []


# ── Bank Operations ──────────────────────────────────────────

async def save_bank_scan(domain: str, results: dict) -> bool:
    """Save scan results for a bank (leaderboard cache)."""
    client = get_client()
    if not client:
        return False
    try:
        # Upsert bank record
        bank_record = {
            "domain": domain,
            "last_scan_results": json.dumps(results),
            "last_scanned_at": datetime.now(timezone.utc).isoformat(),
        }
        client.table("banks").upsert(bank_record, on_conflict="domain").execute()

        # Also insert into scan history for trending
        history = {
            "domain": domain,
            "bank_qms": results.get("bankQms"),
            "ecosystem_qms": results.get("ecosystemQms"),
            "tier": results.get("tier"),
            "vendor_count": results.get("vendorCount", 0),
            "endpoint_count": results.get("endpoints", {}).get("total", 0),
        }
        client.table("scan_history").insert(history).execute()
        return True
    except Exception as e:
        logger.error(f"Failed to save bank scan for {domain}: {e}")
        return False


async def get_bank_leaderboard() -> List[dict]:
    """Get all banks with their latest scan results for leaderboard."""
    client = get_client()
    if not client:
        return []
    try:
        resp = (
            client.table("banks")
            .select("*")
            .not_.is_("last_scan_results", "null")
            .execute()
        )
        results = []
        for row in (resp.data or []):
            scan_data = row.get("last_scan_results")
            if isinstance(scan_data, str):
                scan_data = json.loads(scan_data)
            results.append({
                "id": row["id"],
                "name": row["name"],
                "domain": row["domain"],
                "scanData": scan_data,
            })
        return results
    except Exception as e:
        logger.error(f"Failed to get leaderboard: {e}")
        return []


# ── Alert Signups ────────────────────────────────────────────

async def save_alert_signup(email: str, bank_id: str, bank_name: str = "") -> bool:
    """Save an alert signup."""
    client = get_client()
    if not client:
        return False
    try:
        client.table("alert_signups").upsert({
            "email": email,
            "bank_id": bank_id,
            "bank_name": bank_name,
        }, on_conflict="email,bank_id").execute()
        return True
    except Exception as e:
        logger.error(f"Failed to save alert signup: {e}")
        return False


# ── Integration Settings ─────────────────────────────────────

async def save_user_settings(user_id: str, settings: dict) -> bool:
    """Save integration settings for a user."""
    client = get_client()
    if not client:
        return False
    try:
        record = {"user_id": user_id, **settings, "updated_at": datetime.now(timezone.utc).isoformat()}
        client.table("integration_settings").upsert(record).execute()
        return True
    except Exception as e:
        logger.error(f"Failed to save settings for user {user_id}: {e}")
        return False


async def get_user_settings(user_id: str) -> Optional[dict]:
    """Get integration settings for a user."""
    client = get_client()
    if not client:
        return None
    try:
        resp = (
            client.table("integration_settings")
            .select("*")
            .eq("user_id", user_id)
            .single()
            .execute()
        )
        return resp.data
    except Exception as e:
        logger.error(f"Failed to get settings for user {user_id}: {e}")
        return None


# ── Scan History / Trending ──────────────────────────────────

async def get_scan_trend(domain: str, limit: int = 30) -> List[dict]:
    """Get historical scan scores for a domain."""
    client = get_client()
    if not client:
        return []
    try:
        resp = (
            client.table("scan_history")
            .select("*")
            .eq("domain", domain)
            .order("scanned_at", desc=True)
            .limit(limit)
            .execute()
        )
        return resp.data or []
    except Exception as e:
        logger.error(f"Failed to get scan trend for {domain}: {e}")
        return []
