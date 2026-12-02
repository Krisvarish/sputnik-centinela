"""
Maneuver and Orbit-Change Events feed under /api/v1/events.
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.anomaly import AnomalyEvent
from centinela.models.organization import OrgMembership
from centinela.models.spacecraft import Spacecraft
from centinela.models.user import UserProfile
from centinela.auth.dependencies import get_current_user, get_optional_user
from centinela.services.catalog_service import catalog_service
from centinela.schemas.anomaly import AnomalyEventResponse, AnomalyReviewUpdate

router = APIRouter(prefix="/events", tags=["Events & Maneuvers"])


@router.get("", response_model=List[Dict[str, Any]])
def list_events(
    limit: int = Query(100, ge=0, le=500, description="Max events to return"),
    regime: Optional[str] = Query(None, description="Filter by regime: LEO, MEO, GEO"),
    kind: Optional[str] = Query(None, description="Filter by event kind (e.g. raise, lowering, inclination)"),
    norad_id: Optional[str] = Query(None, description="Filter by NORAD ID"),
    current_user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Retrieve aggregated maneuver and orbit-change events (plus authorized private spacecraft events)."""
    public_events = catalog_service.get_all_events(
        db,
        limit=limit,
        regime=regime,
        kind=kind,
        norad_id=norad_id,
    )

    if not current_user:
        return public_events

    org_ids = [
        m.org_id
        for m in db.query(OrgMembership)
        .filter(OrgMembership.user_id == current_user.id, OrgMembership.status == "active")
        .all()
    ]
    if not org_ids:
        return public_events

    priv_query = (
        db.query(AnomalyEvent, Spacecraft)
        .join(Spacecraft, AnomalyEvent.spacecraft_id == Spacecraft.id)
        .filter(Spacecraft.org_id.in_(org_ids))
    )
    if regime and regime.upper() != "ALL":
        priv_query = priv_query.filter(Spacecraft.regime == regime.upper())
    if kind and kind.upper() != "ALL":
        priv_query = priv_query.filter(AnomalyEvent.kind.ilike(f"%{kind}%"))
    if norad_id and norad_id.isdigit():
        priv_query = priv_query.filter(Spacecraft.norad_id == int(norad_id))

    private_events = []
    for ev, sc in priv_query.order_by(desc(AnomalyEvent.event_date)).all():
        private_events.append({
            "id": ev.id,
            "kind": ev.kind,
            "date": ev.event_date,
            "prev_obs_date": ev.prev_obs_date,
            "delta_a_km": ev.delta_a_km,
            "delta_inc_deg": ev.delta_inc_deg,
            "dv_ms": abs(float(ev.dv_ms)),
            "z": ev.z_score,
            "confirmed": ev.confirmed,
            "note": ev.note,
            "review_state": ev.review_state,
            "spacecraft_id": sc.id,
            "norad_id": str(sc.norad_id) if sc.norad_id else sc.id,
            "name": sc.name,
            "regime": sc.regime,
            "last_alt_km": sc.last_alt_km,
        })

    if not private_events:
        return public_events

    combined = private_events + public_events
    combined.sort(key=lambda item: str(item.get("date") or ""), reverse=True)
    return combined[:limit] if limit > 0 else combined


@router.get("/{id}")
def get_event(
    id: str,
    current_user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Get single anomaly event by ID. Protects private customer spacecraft events."""
    ev = db.query(AnomalyEvent).filter(AnomalyEvent.id == id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

    if ev.spacecraft_id:
        if not current_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required to inspect private spacecraft events"
            )
        from centinela.auth.dependencies import require_spacecraft_access
        require_spacecraft_access(ev.spacecraft_id, min_role="viewer", current_user=current_user, db=db)

    return {
        "id": ev.id,
        "kind": ev.kind,
        "date": ev.event_date,
        "prev_obs_date": ev.prev_obs_date,
        "delta_a_km": ev.delta_a_km,
        "delta_inc_deg": ev.delta_inc_deg,
        "dv_ms": abs(ev.dv_ms),
        "z": ev.z_score,
        "confirmed": ev.confirmed,
        "note": ev.note,
        "review_state": ev.review_state,
        "spacecraft_id": ev.spacecraft_id,
        "catalog_satellite_id": ev.catalog_satellite_id,
    }


def _require_mutable_event(
    event_id: str,
    current_user: UserProfile,
    db: Session,
) -> AnomalyEvent:
    """
    Resolve an AnomalyEvent and verify caller holds operator access on its owning spacecraft.
    Public catalog events (spacecraft_id is None) are read-only and return 403.
    """
    ev = db.query(AnomalyEvent).filter(AnomalyEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

    if not ev.spacecraft_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Public catalog events are read-only; only private spacecraft events can be modified",
        )

    from centinela.auth.dependencies import require_spacecraft_access
    require_spacecraft_access(ev.spacecraft_id, min_role="operator", current_user=current_user, db=db)
    return ev


@router.patch("/{id}")
def update_event_review(
    id: str,
    req: AnomalyReviewUpdate,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update event review state (reviewed, dismissed). Enforces operator access on private spacecraft."""
    ev = _require_mutable_event(id, current_user, db)

    ev.review_state = req.review_state
    if req.review_notes:
        ev.note = f"{ev.note} | Review: {req.review_notes}".strip()
    db.commit()
    return {"id": ev.id, "review_state": ev.review_state, "note": ev.note}


@router.post("/{id}/acknowledge")
def acknowledge_event(
    id: str,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Acknowledge an anomaly event. Enforces operator access on private spacecraft."""
    ev = _require_mutable_event(id, current_user, db)

    ev.review_state = "acknowledged"
    ev.confirmed = True
    db.commit()
    return {"id": ev.id, "status": "acknowledged"}
