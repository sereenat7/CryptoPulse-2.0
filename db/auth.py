"""
Local JWT Authentication for CryptoPulse — Offline Deployment.

Replaces Supabase Auth with local JWT token management.
Uses bcrypt for password hashing and python-jose for JWT tokens.

For PNB bank's air-gapped deployment — no external auth services.
"""

import os
import uuid
import logging
import hashlib
import hmac
import base64
import json
import time
from typing import Optional, Dict, Any, Tuple
from datetime import datetime, timezone, timedelta
from pathlib import Path

logger = logging.getLogger("cryptopulse.auth")

# ── Configuration ────────────────────────────────────────────
JWT_SECRET = os.getenv("JWT_SECRET_KEY", "cryptopulse-default-secret-change-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = int(os.getenv("JWT_EXPIRY_HOURS", "24"))


# ============================================================================
# PASSWORD HASHING — Using hashlib (no external dependency required)
# Falls back gracefully if bcrypt/passlib not available
# ============================================================================

def _hash_password(password: str) -> str:
    """Hash a password using SHA-256 with salt."""
    salt = os.urandom(32)
    key = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    return base64.b64encode(salt + key).decode('utf-8')


def _verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against its hash."""
    try:
        decoded = base64.b64decode(stored_hash.encode('utf-8'))
        salt = decoded[:32]
        stored_key = decoded[32:]
        new_key = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
        return hmac.compare_digest(stored_key, new_key)
    except Exception:
        return False


# ============================================================================
# JWT TOKEN MANAGEMENT — Minimal implementation (no external deps required)
# ============================================================================

def _base64url_encode(data: bytes) -> str:
    """Base64url encode without padding."""
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode('utf-8')


def _base64url_decode(s: str) -> bytes:
    """Base64url decode with padding restoration."""
    s += '=' * (4 - len(s) % 4)
    return base64.urlsafe_b64decode(s.encode('utf-8'))


def create_token(user_id: str, email: str, role: str = "user") -> str:
    """Create a JWT token for a user."""
    try:
        from jose import jwt as jose_jwt
        payload = {
            "sub": user_id,
            "email": email,
            "role": role,
            "iat": int(time.time()),
            "exp": int(time.time()) + (JWT_EXPIRY_HOURS * 3600),
        }
        return jose_jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    except ImportError:
        # Fallback: manual JWT construction
        header = _base64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
        payload_data = {
            "sub": user_id,
            "email": email,
            "role": role,
            "iat": int(time.time()),
            "exp": int(time.time()) + (JWT_EXPIRY_HOURS * 3600),
        }
        payload = _base64url_encode(json.dumps(payload_data).encode())
        signing_input = f"{header}.{payload}".encode()
        signature = hmac.new(JWT_SECRET.encode(), signing_input, hashlib.sha256).digest()
        sig = _base64url_encode(signature)
        return f"{header}.{payload}.{sig}"


def verify_token(token: str) -> Optional[Dict[str, Any]]:
    """
    Verify a JWT token and return the payload.
    Returns None if invalid or expired.
    """
    try:
        from jose import jwt as jose_jwt, JWTError
        payload = jose_jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except ImportError:
        # Fallback: manual JWT verification
        try:
            parts = token.split('.')
            if len(parts) != 3:
                return None

            header_b64, payload_b64, sig_b64 = parts
            signing_input = f"{header_b64}.{payload_b64}".encode()
            expected_sig = hmac.new(JWT_SECRET.encode(), signing_input, hashlib.sha256).digest()
            actual_sig = _base64url_decode(sig_b64)

            if not hmac.compare_digest(expected_sig, actual_sig):
                return None

            payload = json.loads(_base64url_decode(payload_b64))

            # Check expiry
            if payload.get("exp", 0) < time.time():
                return None

            return payload
        except Exception:
            return None
    except Exception:
        return None


# ============================================================================
# USER MANAGEMENT — Uses local SQLite database
# ============================================================================

def _get_db():
    """Get database connection."""
    from db.local_db import get_connection
    return get_connection()


async def register_user(email: str, password: str, full_name: str = "",
                        company: str = "") -> Tuple[bool, str, Optional[Dict]]:
    """
    Register a new user.

    Returns:
        (success, message, user_data)
    """
    if not email or not password:
        return False, "Email and password are required", None

    if len(password) < 8:
        return False, "Password must be at least 8 characters", None

    try:
        conn = _get_db()
        # Check if user exists
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email.lower(),)).fetchone()
        if existing:
            return False, "Email already registered", None

        user_id = str(uuid.uuid4())
        password_hash = _hash_password(password)
        now = datetime.now(timezone.utc).isoformat()

        conn.execute("""
            INSERT INTO users (id, email, password_hash, full_name, company, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (user_id, email.lower(), password_hash, full_name, company, now, now))
        conn.commit()

        token = create_token(user_id, email.lower())

        user_data = {
            "id": user_id,
            "email": email.lower(),
            "full_name": full_name,
            "company": company,
            "role": "user",
            "token": token,
        }

        logger.info(f"User registered: {email}")
        return True, "Registration successful", user_data

    except Exception as e:
        logger.error(f"Registration failed for {email}: {e}")
        return False, f"Registration failed: {str(e)}", None


async def login_user(email: str, password: str) -> Tuple[bool, str, Optional[Dict]]:
    """
    Authenticate a user and return a JWT token.

    Returns:
        (success, message, user_data_with_token)
    """
    if not email or not password:
        return False, "Email and password are required", None

    try:
        conn = _get_db()
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (email.lower(),)
        ).fetchone()

        if not row:
            return False, "Invalid email or password", None

        user = dict(row)

        if not _verify_password(password, user["password_hash"]):
            return False, "Invalid email or password", None

        token = create_token(user["id"], user["email"], user.get("role", "user"))

        user_data = {
            "id": user["id"],
            "email": user["email"],
            "full_name": user.get("full_name", ""),
            "company": user.get("company", ""),
            "role": user.get("role", "user"),
            "token": token,
        }

        logger.info(f"User logged in: {email}")
        return True, "Login successful", user_data

    except Exception as e:
        logger.error(f"Login failed for {email}: {e}")
        return False, f"Login failed: {str(e)}", None


async def get_user_from_token(token: str) -> Optional[Dict[str, Any]]:
    """
    Verify a token and return user info.
    Drop-in replacement for Supabase client.auth.get_user(token).
    """
    payload = verify_token(token)
    if not payload:
        return None

    return {
        "id": payload.get("sub"),
        "email": payload.get("email"),
        "role": payload.get("role", "user"),
    }


async def get_current_user_id(request) -> Optional[str]:
    """
    Extract and verify user ID from request.
    Drop-in replacement for the existing get_current_user() in main.py.
    """
    # Check Authorization header
    auth_header = request.headers.get("Authorization", "")
    token = auth_header.replace("Bearer ", "") if auth_header.startswith("Bearer ") else ""

    # Fallback to query parameter (for SSE connections)
    if not token:
        token = request.query_params.get("token", "")

    if not token:
        return None

    payload = verify_token(token)
    if payload:
        return payload.get("sub")

    return None
