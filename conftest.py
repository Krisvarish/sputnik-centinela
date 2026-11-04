"""
Pytest configuration for Sputnik Centinela test suite.
Ensures src/ and deploy/ are always available on sys.path.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DEPLOY = ROOT / "deploy"

for p in (str(SRC), str(DEPLOY), str(ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)

import pytest
from centinela.config import settings


@pytest.fixture(autouse=True, scope="session")
def setup_test_auth_env():
    """Ensure tests run with predictable symmetric HS256 auth configuration."""
    prev_alg = getattr(settings, "SUPABASE_JWT_ALGORITHM", "HS256")
    prev_sec = getattr(settings, "SUPABASE_JWT_SECRET", "")
    prev_jwks = getattr(settings, "SUPABASE_USE_JWKS", False)
    prev_iss = getattr(settings, "SUPABASE_JWT_ISSUER", "")

    settings.SUPABASE_JWT_ALGORITHM = "HS256"
    settings.SUPABASE_JWT_SECRET = "super-secret-jwt-token-with-at-least-32-chars-long"
    settings.SUPABASE_USE_JWKS = False
    settings.SUPABASE_JWT_ISSUER = ""

    yield

    settings.SUPABASE_JWT_ALGORITHM = prev_alg
    settings.SUPABASE_JWT_SECRET = prev_sec
    settings.SUPABASE_USE_JWKS = prev_jwks
    settings.SUPABASE_JWT_ISSUER = prev_iss
