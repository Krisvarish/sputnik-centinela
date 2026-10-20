"""
Backward-compatibility API routes under /api and root level.
Preserves existing contracts for deploy/static/app.js and existing tests.
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from centinela.config import settings
from centinela.database import get_db
from centinela.services.catalog_service import catalog_service
from centinela.orbital.physics import parse_tle
from centinela.schemas.orbital import TleValidationRequest, TleValidationResponse

legacy_router = APIRouter(prefix="/api", tags=["Legacy Compatibility"])


@legacy_router.get("/meta")
def legacy_meta(db: Session = Depends(get_db)):
    return catalog_service.get_meta(db)


@legacy_router.get("/stats")
def legacy_stats(db: Session = Depends(get_db)):
    return catalog_service.get_stats(db)


@legacy_router.get("/search")
def legacy_search(
    q: str = "",
    regime: Optional[str] = None,
    has_events: Optional[bool] = None,
    status: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    sort_by: str = "name",
    sort_dir: str = "asc",
    db: Session = Depends(get_db),
):
    return catalog_service.search_satellites(
        db,
        q=q,
        regime=regime,
        has_events=has_events,
        status=status,
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@legacy_router.get("/satellite/{norad_id}")
def legacy_satellite(norad_id: str, db: Session = Depends(get_db)):
    if not norad_id.isdigit():
        raise HTTPException(400, "norad_id must be numeric")
    sat = catalog_service.get_satellite_detail(db, norad_id)
    if not sat:
        raise HTTPException(404, "satellite not in the precomputed set")
    return sat


@legacy_router.get("/events")
def legacy_events(
    limit: int = 100,
    regime: Optional[str] = None,
    kind: Optional[str] = None,
    norad_id: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return catalog_service.get_all_events(
        db,
        limit=limit,
        regime=regime,
        kind=kind,
        norad_id=norad_id,
    )


@legacy_router.post("/validate_tle")
def legacy_validate_tle(payload: Dict[str, Any] = Body(...)):
    line1 = payload.get("line1", "")
    line2 = payload.get("line2", "")
    name = payload.get("name")
    return parse_tle(str(line1), str(line2), name)


@legacy_router.get("/config")
def legacy_config():
    """Return non-sensitive client runtime configuration."""
    return {
        "supabase_url": settings.SUPABASE_URL,
        "supabase_key": settings.SUPABASE_KEY,
        "app_name": settings.APP_NAME,
        "app_version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "worker_enabled": settings.WORKER_ENABLED,
    }
