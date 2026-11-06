"""
Satellite intelligence endpoints under /api/v1/satellites.
Provides historical records, forecasts, anomaly events, and trajectory elements.
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.services.catalog_service import catalog_service
from centinela.models.spacecraft import Spacecraft
from centinela.auth.dependencies import get_optional_user
from centinela.models.user import UserProfile

from datetime import datetime, timezone
from centinela.orbital.propagator import trajectory_service
from centinela.orbital.omm import synthesize_omm_from_elements

router = APIRouter(prefix="/satellites", tags=["Satellite Intelligence"])


def resolve_satellite(
    satellite_id: str,
    db: Session,
    user: Optional[UserProfile]
) -> Dict[str, Any]:
    """
    Resolve satellite by ID (either public catalog NORAD ID/UUID or private spacecraft UUID).
    Enforces authorization if private.
    """
    # 1. Check public catalog first
    cat_sat = catalog_service.get_satellite_detail(db, satellite_id)
    if cat_sat:
        return cat_sat

    # 2. Check private spacecraft
    sc = db.query(Spacecraft).filter(Spacecraft.id == satellite_id).first()
    if sc:
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required to view private spacecraft data",
            )
        from centinela.auth.dependencies import verify_org_role
        verify_org_role(sc.org_id, user.id, "viewer", db)
        from centinela.services.spacecraft_service import spacecraft_service
        return spacecraft_service.get_spacecraft_detail(db, sc)

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Satellite '{satellite_id}' not found",
    )


@router.get("/{id}")
def get_satellite(
    id: str,
    db: Session = Depends(get_db),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Retrieve full satellite record including history, events, and trajectory elements."""
    return resolve_satellite(id, db, user)


@router.get("/{id}/history")
def get_satellite_history(
    id: str,
    days: int = Query(60, ge=1, le=365, description="Number of historical days to retrieve"),
    db: Session = Depends(get_db),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Retrieve historical physical elements (a_km, inc_deg, date)."""
    sat = resolve_satellite(id, db, user)
    history = sat.get("history", [])
    if days > 0:
        history = history[-days:]
    return {
        "id": id,
        "name": sat.get("name"),
        "regime": sat.get("regime"),
        "history_count": len(history),
        "history": history,
    }


@router.get("/{id}/forecasts")
def get_satellite_forecasts(
    id: str,
    db: Session = Depends(get_db),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Retrieve scientific trajectory forecasts across horizons (+1, +7, +14, +30 days) and conformal intervals."""
    sat = resolve_satellite(id, db, user)
    forecast = sat.get("forecast")
    if not forecast:
        return {
            "id": id,
            "supported": False,
            "reason": sat.get("reason") or "Insufficient observation history or unsupported regime",
            "notes": sat.get("notes", []),
            "forecasts": None,
        }
    return {
        "id": id,
        "supported": True,
        "model_version": sat.get("model_version", "sputnik-centinela-v3"),
        "as_of": sat.get("as_of"),
        "last_obs": sat.get("last_obs"),
        "age_days": sat.get("age_days"),
        "stale": sat.get("stale", False),
        "last_a_km": sat.get("last_a_km"),
        "last_alt_km": sat.get("last_alt_km"),
        "notes": sat.get("notes", []),
        "forecasts": forecast,
    }


@router.get("/{id}/anomalies")
def get_satellite_anomalies(
    id: str,
    window_days: int = Query(30, ge=1, le=365, description="Historical anomaly detection window (default 30 days)"),
    db: Session = Depends(get_db),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Retrieve detected orbit-change events (burn raises/lowerings, plane changes)."""
    sat = resolve_satellite(id, db, user)
    events = sat.get("events", [])
    return {
        "id": id,
        "name": sat.get("name"),
        "regime": sat.get("regime"),
        "window_days": window_days,
        "events_count": len(events),
        "events": events,
    }


@router.get("/{id}/state")
def get_satellite_state(
    id: str,
    at: Optional[str] = Query(None, description="Target UTC ISO timestamp for propagation (default now)"),
    db: Session = Depends(get_db),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Retrieve timestamped SGP4/SDP4 propagated position and velocity in TEME and ITRF."""
    sat = resolve_satellite(id, db, user)
    omm_data = sat.get("omm")
    if not omm_data and sat.get("status") != "unsupported" and sat.get("last_a_km") and sat.get("last_inc_deg") is not None:
        synthesized = synthesize_omm_from_elements(
            norad_cat_id=sat.get("norad_id", id),
            name=sat.get("name", ""),
            a_km=sat.get("last_a_km"),
            inc_deg=sat.get("last_inc_deg"),
            ecc=sat.get("last_ecc"),
            epoch=sat.get("last_obs") or sat.get("as_of"),
            regime=sat.get("regime"),
        )
        if synthesized:
            omm_data = synthesized.to_dict()

    target_dt = None
    if at:
        try:
            target_dt = datetime.fromisoformat(at.replace("Z", "+00:00"))
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid ISO-8601 UTC timestamp format for 'at': {at}",
            )

    if not omm_data:
        return {
            "id": id,
            "norad_id": sat.get("norad_id"),
            "name": sat.get("name"),
            "regime": sat.get("regime"),
            "status": sat.get("status"),
            "propagation_available": False,
            "reason": sat.get("reason") or "Complete GP/OMM elements not available for this satellite",
            "frame": "TEME / WGS-72",
        }

    state = trajectory_service.get_state(omm_data, target_dt)
    resp = state.to_dict()
    resp["id"] = id
    resp["propagation_available"] = state.is_valid
    return resp


@router.get("/{id}/trajectory")
def get_satellite_trajectory(
    id: str,
    start: Optional[str] = Query(None, description="Start UTC ISO timestamp (default now)"),
    duration_seconds: Optional[float] = Query(None, description="Arc duration in seconds (default 1 orbital period)"),
    samples: int = Query(180, ge=30, le=720, description="Number of trajectory samples"),
    db: Session = Depends(get_db),
    user: Optional[UserProfile] = Depends(get_optional_user),
):
    """Retrieve SGP4 propagated orbit arc trajectory samples in TEME & ITRF coordinates."""
    sat = resolve_satellite(id, db, user)
    omm_data = sat.get("omm")
    if not omm_data and sat.get("status") != "unsupported" and sat.get("last_a_km") and sat.get("last_inc_deg") is not None:
        synthesized = synthesize_omm_from_elements(
            norad_cat_id=sat.get("norad_id", id),
            name=sat.get("name", ""),
            a_km=sat.get("last_a_km"),
            inc_deg=sat.get("last_inc_deg"),
            ecc=sat.get("last_ecc"),
            epoch=sat.get("last_obs") or sat.get("as_of"),
            regime=sat.get("regime"),
        )
        if synthesized:
            omm_data = synthesized.to_dict()

    start_dt = None
    if start:
        try:
            start_dt = datetime.fromisoformat(start.replace("Z", "+00:00"))
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid ISO-8601 UTC timestamp format for 'start': {start}",
            )

    base_response = {
        "id": id,
        "name": sat.get("name"),
        "regime": sat.get("regime"),
        "status": sat.get("status"),
        "last_a_km": sat.get("last_a_km"),
        "last_alt_km": sat.get("last_alt_km"),
        "last_inc_deg": sat.get("last_inc_deg"),
        "last_ecc": sat.get("last_ecc"),
        "last_obs_date": sat.get("last_obs") or sat.get("as_of"),
        "reference_frame": "TEME / WGS-72 Mean Brouwer",
    }

    if not omm_data:
        base_response["propagation_available"] = False
        base_response["reason"] = sat.get("reason") or "Complete GP/OMM elements not available for this satellite"
        base_response["samples"] = []
        return base_response

    traj = trajectory_service.get_trajectory(
        omm_data,
        start_utc=start_dt,
        duration_seconds=duration_seconds,
        samples=samples,
    )
    base_response.update(traj)
    base_response["propagation_available"] = True
    return base_response

