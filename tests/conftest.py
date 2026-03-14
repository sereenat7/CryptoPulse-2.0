"""
Pytest configuration and shared fixtures for CryptoPulse backend tests.
"""
import os
import pytest

# Set env vars before importing app so Supabase/Redis don't error out
os.environ.setdefault("SUPABASE_URL", "")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("SHODAN_API_KEY", "")
os.environ.setdefault("CENSYS_PAT", "")
os.environ.setdefault("GEMINI_API_KEY", "")

from fastapi.testclient import TestClient
from main import app


@pytest.fixture(scope="session")
def client():
    """FastAPI TestClient shared across all tests."""
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
