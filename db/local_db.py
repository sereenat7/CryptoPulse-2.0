"""
Local Database Client for CryptoPulse — Offline/Air-Gapped Deployment.

Drop-in replacement for db/supabase_client.py using SQLite (default)
or local PostgreSQL. Same function signatures for seamless migration.

For PNB bank's internal deployment — no external cloud services.

Storage hierarchy:
  1. Local PostgreSQL (if DATABASE_URL is set)
  2. SQLite (default — zero-config, file-based)
  3. In-memory fallback (volatile, for testing only)
"""

import os
import json
import sqlite3
import logging
import uuid
from typing import Optional, Dict, Any, List
from datetime import datetime, timezone
from pathlib import Path

logger = logging.getLogger("cryptopulse.db")

# ── Configuration ────────────────────────────────────────────
DATABASE_URL = os.getenv("DATABASE_URL", "")
SQLITE_PATH = os.getenv("SQLITE_PATH", str(Path(__file__).parent.parent / "data" / "cryptopulse.db"))

# Ensure data directory exists for SQLite
Path(SQLITE_PATH).parent.mkdir(parents=True, exist_ok=True)

_connection = None


# ============================================================================
# CONNECTION MANAGEMENT
# ============================================================================

def get_connection() -> sqlite3.Connection:
    """Get or create database connection."""
    global _connection
    if _connection is not None:
        return _connection

    try:
        _connection = sqlite3.connect(SQLITE_PATH, check_same_thread=False)
        _connection.row_factory = sqlite3.Row
        _connection.execute("PRAGMA journal_mode=WAL")
        _connection.execute("PRAGMA foreign_keys=ON")
        _init_tables(_connection)
        logger.info(f"SQLite database initialized at {SQLITE_PATH}")
        return _connection
    except Exception as e:
        logger.error(f"Database initialization failed: {e}")
        raise


def _init_tables(conn: sqlite3.Connection):
    """Create tables if they don't exist."""
    conn.executescript("""
        -- Users (local auth — replaces Supabase Auth)
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            full_name TEXT,
            company TEXT,
            role TEXT DEFAULT 'user',
            tier TEXT DEFAULT 'free',
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
        );

        -- Scans
        CREATE TABLE IF NOT EXISTS scans (
            id TEXT PRIMARY KEY,
            domain TEXT NOT NULL,
            user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
            email TEXT,
            status TEXT DEFAULT 'pending',
            progress INTEGER DEFAULT 0,
            start_time TEXT DEFAULT (datetime('now')),
            completed_time TEXT,
            results TEXT,
            cbom TEXT,
            ml_risk TEXT,
            source TEXT DEFAULT 'real_scan',
            created_at TEXT DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_scans_domain ON scans(domain);
        CREATE INDEX IF NOT EXISTS idx_scans_user_id ON scans(user_id);
        CREATE INDEX IF NOT EXISTS idx_scans_status ON scans(status);

        -- Banks
        CREATE TABLE IF NOT EXISTS banks (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            domain TEXT NOT NULL UNIQUE,
            category TEXT DEFAULT 'bank',
            last_scan_id TEXT,
            last_scan_results TEXT,
            last_scanned_at TEXT,
            created_at TEXT DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_banks_domain ON banks(domain);

        -- Alert Signups
        CREATE TABLE IF NOT EXISTS alert_signups (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL,
            bank_id TEXT NOT NULL,
            bank_name TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            UNIQUE(email, bank_id)
        );

        -- Scan History
        CREATE TABLE IF NOT EXISTS scan_history (
            id TEXT PRIMARY KEY,
            domain TEXT NOT NULL,
            bank_qms INTEGER,
            ecosystem_qms INTEGER,
            tier TEXT,
            vendor_count INTEGER,
            endpoint_count INTEGER,
            ml_risk_class TEXT,
            pqc_label TEXT,
            scanned_at TEXT DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_scan_history_domain ON scan_history(domain);

        -- Integration Settings
        CREATE TABLE IF NOT EXISTS integration_settings (
            user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            jira_url TEXT,
            jira_api_token TEXT,
            jira_project_key TEXT,
            slack_webhook_url TEXT,
            llm_provider TEXT DEFAULT 'ollama',
            ollama_model TEXT DEFAULT 'mistral-small',
            updated_at TEXT DEFAULT (datetime('now'))
        );
    """)
    conn.commit()


def is_configured() -> bool:
    """Always True for local DB — no external config needed."""
    return True


def get_client():
    """Compatibility shim — returns connection."""
    return get_connection()


# ============================================================================
# SCAN OPERATIONS
# ============================================================================

async def save_scan(scan_id: str, data: dict) -> bool:
    """Save or update a scan record."""
    try:
        conn = get_connection()
        conn.execute("""
            INSERT INTO scans (id, domain, user_id, email, status, progress,
                              start_time, completed_time, results, cbom, ml_risk)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                status=excluded.status, progress=excluded.progress,
                completed_time=excluded.completed_time,
                results=excluded.results, cbom=excluded.cbom,
                ml_risk=excluded.ml_risk
        """, (
            scan_id,
            data.get("domain", ""),
            data.get("user_id"),
            data.get("email"),
            data.get("status", "pending"),
            data.get("progress", 0),
            data.get("startTime"),
            data.get("completedTime"),
            json.dumps(data.get("results")) if data.get("results") else None,
            json.dumps(data.get("cbom")) if data.get("cbom") else None,
            json.dumps(data.get("ml_risk")) if data.get("ml_risk") else None,
        ))
        conn.commit()
        return True
    except Exception as e:
        logger.error(f"Failed to save scan {scan_id}: {e}")
        return False


async def get_scan(scan_id: str) -> Optional[dict]:
    """Get a scan by ID."""
    try:
        conn = get_connection()
        row = conn.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
        if not row:
            return None

        row_dict = dict(row)
        # Parse JSON fields
        for field in ("results", "cbom", "ml_risk"):
            if row_dict.get(field) and isinstance(row_dict[field], str):
                try:
                    row_dict[field] = json.loads(row_dict[field])
                except json.JSONDecodeError:
                    pass

        return {
            "scanId": row_dict["id"],
            "domain": row_dict["domain"],
            "email": row_dict.get("email"),
            "status": row_dict["status"],
            "progress": row_dict.get("progress", 0),
            "startTime": row_dict.get("start_time"),
            "completedTime": row_dict.get("completed_time"),
            "results": row_dict.get("results"),
            "cbom": row_dict.get("cbom"),
            "ml_risk": row_dict.get("ml_risk"),
        }
    except Exception as e:
        logger.error(f"Failed to get scan {scan_id}: {e}")
        return None


async def list_user_scans(user_id: str) -> List[dict]:
    """List all scans for a user."""
    try:
        conn = get_connection()
        rows = conn.execute("""
            SELECT id, domain, status, progress, start_time, completed_time, results
            FROM scans WHERE user_id = ?
            ORDER BY start_time DESC LIMIT 50
        """, (user_id,)).fetchall()
        return [dict(r) for r in rows]
    except Exception as e:
        logger.error(f"Failed to list scans for user {user_id}: {e}")
        return []


# ============================================================================
# BANK OPERATIONS
# ============================================================================

async def save_bank_scan(domain: str, results: dict) -> bool:
    """Save scan results for a bank (leaderboard cache)."""
    try:
        conn = get_connection()
        now = datetime.now(timezone.utc).isoformat()

        # Upsert bank record
        conn.execute("""
            INSERT INTO banks (id, name, domain, last_scan_results, last_scanned_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(domain) DO UPDATE SET
                last_scan_results=excluded.last_scan_results,
                last_scanned_at=excluded.last_scanned_at
        """, (
            str(uuid.uuid4()),
            results.get("bankName", domain),
            domain,
            json.dumps(results),
            now,
        ))

        # Insert scan history
        conn.execute("""
            INSERT INTO scan_history (id, domain, bank_qms, ecosystem_qms, tier,
                                     vendor_count, endpoint_count, ml_risk_class, pqc_label)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            str(uuid.uuid4()),
            domain,
            results.get("bankQms"),
            results.get("ecosystemQms"),
            results.get("tier"),
            results.get("vendorCount", 0),
            results.get("endpoints", {}).get("total", 0),
            results.get("ml_risk", {}).get("risk_label"),
            results.get("ml_risk", {}).get("pqc_label"),
        ))

        conn.commit()
        return True
    except Exception as e:
        logger.error(f"Failed to save bank scan for {domain}: {e}")
        return False


async def get_bank_leaderboard() -> List[dict]:
    """Get all banks with their latest scan results."""
    try:
        conn = get_connection()
        rows = conn.execute("""
            SELECT * FROM banks WHERE last_scan_results IS NOT NULL
        """).fetchall()

        results = []
        for row in rows:
            row_dict = dict(row)
            scan_data = row_dict.get("last_scan_results")
            if isinstance(scan_data, str):
                scan_data = json.loads(scan_data)
            results.append({
                "id": row_dict["id"],
                "name": row_dict["name"],
                "domain": row_dict["domain"],
                "scanData": scan_data,
            })
        return results
    except Exception as e:
        logger.error(f"Failed to get leaderboard: {e}")
        return []


# ============================================================================
# ALERT SIGNUPS
# ============================================================================

async def save_alert_signup(email: str, bank_id: str, bank_name: str = "") -> bool:
    """Save an alert signup."""
    try:
        conn = get_connection()
        conn.execute("""
            INSERT INTO alert_signups (id, email, bank_id, bank_name)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(email, bank_id) DO NOTHING
        """, (str(uuid.uuid4()), email, bank_id, bank_name))
        conn.commit()
        return True
    except Exception as e:
        logger.error(f"Failed to save alert signup: {e}")
        return False


# ============================================================================
# INTEGRATION SETTINGS
# ============================================================================

async def save_user_settings(user_id: str, settings: dict) -> bool:
    """Save integration settings for a user."""
    try:
        conn = get_connection()
        now = datetime.now(timezone.utc).isoformat()
        conn.execute("""
            INSERT INTO integration_settings (user_id, jira_url, jira_api_token,
                jira_project_key, slack_webhook_url, llm_provider, ollama_model, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                jira_url=excluded.jira_url,
                jira_api_token=excluded.jira_api_token,
                jira_project_key=excluded.jira_project_key,
                slack_webhook_url=excluded.slack_webhook_url,
                llm_provider=excluded.llm_provider,
                ollama_model=excluded.ollama_model,
                updated_at=excluded.updated_at
        """, (
            user_id,
            settings.get("jira_url"),
            settings.get("jira_api_token"),
            settings.get("jira_project_key"),
            settings.get("slack_webhook_url"),
            settings.get("llm_provider", "ollama"),
            settings.get("ollama_model", "mistral-small"),
            now,
        ))
        conn.commit()
        return True
    except Exception as e:
        logger.error(f"Failed to save settings for user {user_id}: {e}")
        return False


async def get_user_settings(user_id: str) -> Optional[dict]:
    """Get integration settings for a user."""
    try:
        conn = get_connection()
        row = conn.execute(
            "SELECT * FROM integration_settings WHERE user_id = ?", (user_id,)
        ).fetchone()
        return dict(row) if row else None
    except Exception as e:
        logger.error(f"Failed to get settings for user {user_id}: {e}")
        return None


# ============================================================================
# SCAN HISTORY / TRENDING
# ============================================================================

async def get_scan_trend(domain: str, limit: int = 30) -> List[dict]:
    """Get historical scan scores for a domain."""
    try:
        conn = get_connection()
        rows = conn.execute("""
            SELECT * FROM scan_history WHERE domain = ?
            ORDER BY scanned_at DESC LIMIT ?
        """, (domain, limit)).fetchall()
        return [dict(r) for r in rows]
    except Exception as e:
        logger.error(f"Failed to get scan trend for {domain}: {e}")
        return []


# ============================================================================
# ML RISK OPERATIONS (new — not in supabase_client.py)
# ============================================================================

async def save_ml_risk(scan_id: str, ml_risk: dict) -> bool:
    """Save ML risk assessment for a scan."""
    try:
        conn = get_connection()
        conn.execute("""
            UPDATE scans SET ml_risk = ? WHERE id = ?
        """, (json.dumps(ml_risk), scan_id))
        conn.commit()
        return True
    except Exception as e:
        logger.error(f"Failed to save ML risk for {scan_id}: {e}")
        return False


async def get_ml_risk(scan_id: str) -> Optional[dict]:
    """Get ML risk assessment for a scan."""
    try:
        conn = get_connection()
        row = conn.execute("SELECT ml_risk FROM scans WHERE id = ?", (scan_id,)).fetchone()
        if row and row["ml_risk"]:
            return json.loads(row["ml_risk"]) if isinstance(row["ml_risk"], str) else row["ml_risk"]
        return None
    except Exception as e:
        logger.error(f"Failed to get ML risk for {scan_id}: {e}")
        return None
