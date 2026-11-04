"""
Central configuration settings for Sputnik Centinela.
Reads environment variables with production-ready defaults.
"""
import os
from pathlib import Path
from typing import List

REPO_ROOT = Path(__file__).resolve().parents[2]

def _load_env_file(filepath: Path) -> None:
    if not filepath.is_file():
        return
    with open(filepath, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            if "=" in line:
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip("\"'")
                if key and key not in os.environ:
                    os.environ[key] = val

try:
    from dotenv import load_dotenv
    load_dotenv(REPO_ROOT / ".env")
except ImportError:
    _load_env_file(REPO_ROOT / ".env")


class Settings:
    REPO_ROOT: Path = REPO_ROOT
    # Environment
    ENVIRONMENT: str = os.environ.get("ENVIRONMENT", "development")
    DEBUG: bool = os.environ.get("DEBUG", "false").lower() in ("true", "1", "yes")

    # Base URLs & CORS
    APP_NAME: str = "Sputnik Centinela"
    APP_VERSION: str = "3.1.0"
    PUBLIC_URL: str = os.environ.get("PUBLIC_URL", "http://localhost:8000")
    CORS_ORIGINS: List[str] = [
        origin.strip()
        for origin in os.environ.get("CORS_ORIGINS", "*").split(",")
        if origin.strip()
    ]

    # Database
    DATABASE_URL: str = os.environ.get(
        "DATABASE_URL",
        f"sqlite:///{REPO_ROOT}/sputnik.db"
    ).strip("\"' \t\r\n")
    # Handle Render / Supabase Postgres URL scheme (postgres:// -> postgresql+psycopg://)
    if DATABASE_URL.startswith("postgres://"):
        DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
    elif DATABASE_URL.startswith("postgresql://") and not DATABASE_URL.startswith("postgresql+"):
        DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

    DB_POOL_SIZE: int = int(os.environ.get("DB_POOL_SIZE", "10"))
    DB_MAX_OVERFLOW: int = int(os.environ.get("DB_MAX_OVERFLOW", "20"))
    DB_POOL_TIMEOUT: int = int(os.environ.get("DB_POOL_TIMEOUT", "30"))

    # Supabase Auth & JWT
    SUPABASE_URL: str = os.environ.get("SUPABASE_URL", "")
    SUPABASE_KEY: str = os.environ.get("SUPABASE_KEY", "")
    SUPABASE_SERVICE_ROLE_KEY: str = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    SUPABASE_JWT_SECRET: str = os.environ.get("SUPABASE_JWT_SECRET", "super-secret-jwt-token-with-at-least-32-chars-long")
    SUPABASE_JWT_PUBLIC_KEY: str = os.environ.get("SUPABASE_JWT_PUBLIC_KEY", "")
    SUPABASE_JWKS_URL: str = os.environ.get("SUPABASE_JWKS_URL", "")
    SUPABASE_USE_JWKS: bool = os.environ.get("SUPABASE_USE_JWKS", "false").lower() in ("true", "1", "yes")
    # Auto-enable JWKS if SUPABASE_JWKS_URL is explicitly set and SUPABASE_USE_JWKS was not explicitly provided in env
    if "SUPABASE_USE_JWKS" not in os.environ and SUPABASE_JWKS_URL:
        SUPABASE_USE_JWKS = True
    # Auto-derive default Supabase JWKS endpoint if enabled and URL not provided
    if SUPABASE_USE_JWKS and not SUPABASE_JWKS_URL and SUPABASE_URL:
        SUPABASE_JWKS_URL = f"{SUPABASE_URL.rstrip('/')}/auth/v1/.well-known/jwks.json"

    SUPABASE_JWT_ALGORITHM: str = os.environ.get("SUPABASE_JWT_ALGORITHM", "HS256")
    SUPABASE_JWT_AUDIENCE: str = os.environ.get("SUPABASE_JWT_AUDIENCE", "authenticated")
    SUPABASE_JWT_ISSUER: str = os.environ.get("SUPABASE_JWT_ISSUER", "")

    # Supabase Storage & Local Fallback
    SUPABASE_STORAGE_BUCKET: str = os.environ.get("SUPABASE_STORAGE_BUCKET", "centinela-private-uploads")
    STORAGE_BACKEND: str = os.environ.get("STORAGE_BACKEND", "auto")  # auto, supabase, local
    STORAGE_LOCAL_DIR: Path = Path(os.environ.get("STORAGE_LOCAL_DIR", str(REPO_ROOT / "data" / "storage")))

    # Public Data Sources
    CELESTRAK_BASE_URL: str = os.environ.get("CELESTRAK_BASE_URL", "https://celestrak.org")
    SPACETRACK_USER: str = os.environ.get("SPACETRACK_USER", "")
    SPACETRACK_PASS: str = os.environ.get("SPACETRACK_PASS", "")

    # Static Data Directory (precomputed catalog)
    DATA_DIR: Path = Path(os.environ.get("DATA_DIR", str(REPO_ROOT / "deploy" / "data")))

    # File Ingestion Limits
    MAX_UPLOAD_SIZE_BYTES: int = int(os.environ.get("MAX_UPLOAD_SIZE_BYTES", str(25 * 1024 * 1024)))  # 25 MB
    MAX_RECORDS_PER_UPLOAD: int = int(os.environ.get("MAX_RECORDS_PER_UPLOAD", "50000"))

    # Worker & Job Queue
    WORKER_ID: str = os.environ.get("WORKER_ID", f"worker-{os.getpid()}")
    WORKER_POLL_INTERVAL_SECONDS: float = float(os.environ.get("WORKER_POLL_INTERVAL_SECONDS", "2.0"))
    WORKER_LEASE_SECONDS: int = int(os.environ.get("WORKER_LEASE_SECONDS", "300"))
    MAX_JOB_RETRIES: int = int(os.environ.get("MAX_JOB_RETRIES", "3"))
    WORKER_ENABLED: bool = os.environ.get("WORKER_ENABLED", "true").lower() in ("true", "1", "yes")



settings = Settings()
