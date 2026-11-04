"""
Public runtime configuration endpoint under /api/v1/config.
Exposes only non-sensitive client configuration (Supabase URL, publishable key, app version).
"""
from fastapi import APIRouter
from centinela.config import settings

router = APIRouter(prefix="/config", tags=["Configuration"])


@router.get("/public")
def get_public_config():
    """
    Exposes safe client-side runtime configuration.
    Strictly excludes database connection strings, JWT secrets, and service-role keys.
    """
    return {
        "supabase_url": settings.SUPABASE_URL,
        "supabase_key": settings.SUPABASE_KEY,
        "app_name": settings.APP_NAME,
        "app_version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "worker_enabled": settings.WORKER_ENABLED,
    }
