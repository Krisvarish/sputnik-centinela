"""
Public catalog API routes under /api/v1/catalog.
"""
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.services.catalog_service import catalog_service
from centinela.schemas.catalog import (
    CatalogSatelliteSummary,
    CatalogSatelliteDetail,
    CatalogMetaResponse,
    CatalogStatsResponse,
)

router = APIRouter(prefix="/catalog", tags=["Catalog"])


@router.get("/satellites", response_model=List[CatalogSatelliteSummary])
def list_catalog_satellites(
    q: str = Query("", description="Search by name or NORAD catalog ID"),
    regime: Optional[str] = Query(None, description="Filter by orbital regime: LEO, MEO, GEO"),
    has_events: Optional[bool] = Query(None, description="Filter satellites with detected events"),
    status: Optional[str] = Query(None, description="Filter by status: ok, unsupported"),
    limit: int = Query(50, ge=0, le=500, description="Page limit (0 for unlimited)"),
    offset: int = Query(0, ge=0, description="Offset for pagination"),
    sort_by: str = Query("name", description="Field to sort by: name, norad_id, altitude, events, regime"),
    sort_dir: str = Query("asc", description="Sort direction: asc or desc"),
    db: Session = Depends(get_db),
):
    """List public satellites with filtering, search, and pagination."""
    items = catalog_service.search_satellites(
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
    return items


@router.get("/satellites/{id}", response_model=CatalogSatelliteDetail)
def get_catalog_satellite(id: str, db: Session = Depends(get_db)):
    """Retrieve detailed satellite record by NORAD catalog ID or UUID."""
    sat = catalog_service.get_satellite_detail(db, id)
    if not sat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Satellite '{id}' not found in public catalog",
        )
    return sat


@router.get("/meta", response_model=CatalogMetaResponse)
def get_catalog_meta(db: Session = Depends(get_db)):
    """Retrieve catalog metadata and evaluation summary."""
    return catalog_service.get_meta(db)


@router.get("/stats", response_model=CatalogStatsResponse)
def get_catalog_stats(db: Session = Depends(get_db)):
    """Retrieve catalog statistics across regimes and events."""
    return catalog_service.get_stats(db)
