"""
Fleet and Watchlist endpoints under /api/v1/fleet.
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.auth.dependencies import get_current_user, get_optional_user, verify_org_role
from centinela.schemas.fleet import FleetItemCreate, FleetExportReport
from centinela.services.fleet_service import fleet_service

router = APIRouter(prefix="/fleet", tags=["Fleet & Watchlist"])


@router.get("", response_model=List[Dict[str, Any]])
def get_fleet(
    org_id: Optional[str] = Query(None, description="Organization ID for team fleet"),
    current_user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """
    Retrieve fleet items.
    If org_id is provided, requires authenticated membership with viewer role.
    If anonymous and no org_id, returns empty list so frontend can fall back to browser localStorage.
    """
    if org_id:
        if not current_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required to view organization fleet"
            )
        verify_org_role(org_id, current_user.id, "viewer", db)
        return fleet_service.get_fleet_items(db, org_id=org_id)

    if not current_user:
        return []

    return fleet_service.get_fleet_items(db, user_id=current_user.id)


@router.post("", status_code=status.HTTP_201_CREATED)
def add_to_fleet(
    req: FleetItemCreate,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add a public satellite or private spacecraft to user/org fleet."""
    if req.org_id:
        verify_org_role(req.org_id, current_user.id, "operator", db)

    item = fleet_service.add_to_fleet(db, req, user_id=current_user.id, org_id=req.org_id)
    return {
        "id": item.id,
        "catalog_satellite_id": item.catalog_satellite_id,
        "spacecraft_id": item.spacecraft_id,
        "created_at": item.created_at,
    }


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_from_fleet(
    item_id: str,
    org_id: Optional[str] = Query(None),
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove item from fleet. Enforces organization role or personal ownership."""
    if org_id:
        verify_org_role(org_id, current_user.id, "operator", db)

    fleet_service.remove_from_fleet(db, item_id, user_id=current_user.id, org_id=org_id)
    return None


@router.get("/export", response_model=FleetExportReport)
def export_fleet(
    org_id: Optional[str] = Query(None),
    current_user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Export complete fleet dossier report as structured JSON."""
    if org_id:
        if not current_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required to export organization fleet"
            )
        verify_org_role(org_id, current_user.id, "viewer", db)
        return fleet_service.export_fleet_report(db, org_id=org_id)

    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to export fleet"
        )

    return fleet_service.export_fleet_report(db, user_id=current_user.id)
