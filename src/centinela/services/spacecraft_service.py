"""
Spacecraft service managing private customer-owned spacecraft.
Enforces tenant isolation and ownership validation.
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import desc

from centinela.models.spacecraft import Spacecraft
from centinela.models.organization import Organization
from centinela.models.orbital_record import OrbitalRecord
from centinela.models.forecast import ForecastRun, ForecastPoint
from centinela.models.anomaly import AnomalyEvent
from centinela.schemas.spacecraft import SpacecraftRegisterRequest, SpacecraftUpdateRequest
from centinela.models.base import utcnow
from centinela.orbital.omm import synthesize_omm_from_elements


class SpacecraftService:
    @staticmethod
    def register_spacecraft(db: Session, req: SpacecraftRegisterRequest, user_id: str) -> Spacecraft:
        """
        Register a new customer spacecraft.
        Ensures customer-defined identifier is unique within the owning organisation.
        """
        # Verify org exists
        org = db.query(Organization).filter(Organization.id == req.org_id).first()
        if not org:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found")

        # Check duplicate custom_id in this org
        existing = (
            db.query(Spacecraft)
            .filter(
                Spacecraft.org_id == req.org_id,
                Spacecraft.custom_id == req.custom_id.strip()
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Spacecraft with callsign/ID '{req.custom_id}' is already registered in this organization."
            )

        sc = Spacecraft(
            org_id=req.org_id,
            catalog_satellite_id=req.catalog_satellite_id,
            name=req.name.strip(),
            custom_id=req.custom_id.strip(),
            intl_designator=req.intl_designator,
            norad_id=req.norad_id,
            operator=req.operator,
            regime=req.regime or "OTHER",
            status="active",
            visibility=req.visibility,
            monitoring_enabled=req.monitoring_enabled,
            mission_metadata=req.mission_metadata,
            config_json=req.config_json,
        )
        db.add(sc)
        db.commit()
        db.refresh(sc)
        return sc

    @staticmethod
    def list_spacecraft_for_org(db: Session, org_id: str) -> List[Spacecraft]:
        """List all spacecraft belonging to an organization."""
        return db.query(Spacecraft).filter(Spacecraft.org_id == org_id).order_by(Spacecraft.name.asc()).all()

    @staticmethod
    def get_spacecraft_detail(db: Session, sc: Spacecraft) -> Dict[str, Any]:
        """Build detailed representation of a private spacecraft."""
        history = [
            {"date": r.record_timestamp.strftime("%Y-%m-%d"), "a_km": r.a_km, "inc_deg": r.inc_deg}
            for r in sc.orbital_records[-60:]
        ]
        events = [
            {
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
            }
            for ev in sc.anomaly_events
        ]

        latest_forecast = None
        model_version = "sputnik-centinela-v3"
        if sc.forecast_runs:
            latest_run = sc.forecast_runs[0]
            model_version = latest_run.model_name or model_version
            f_tree: Dict[str, Dict[str, Any]] = {"a_km": {}, "inc_deg": {}}
            for pt in latest_run.points:
                f_tree.setdefault(pt.target_variable, {})[str(pt.horizon_days)] = {
                    "point": pt.point_estimate,
                    "baseline": pt.baseline_estimate,
                    "baseline_name": pt.baseline_name,
                    "ml_correction": pt.ml_correction,
                    "ml_used": pt.ml_used,
                    "lo": pt.interval_lo,
                    "hi": pt.interval_hi,
                }
            latest_forecast = f_tree

        omm_dict = None
        if sc.last_a_km and sc.last_inc_deg is not None:
            synthesized = synthesize_omm_from_elements(
                norad_cat_id=sc.norad_id or sc.id,
                name=sc.name,
                a_km=sc.last_a_km,
                inc_deg=sc.last_inc_deg,
                ecc=sc.last_ecc,
                epoch=sc.last_obs_date,
                regime=sc.regime,
                intl_designator=sc.intl_designator,
            )
            if synthesized:
                omm_dict = synthesized.to_dict()

        forecast_reason = None
        if latest_forecast is None:
            forecast_reason = (
                "Offline trajectory forecasting requires at least 8 observations across 21 days."
            )

        return {
            "id": sc.id,
            "org_id": sc.org_id,
            "is_private": True,
            "catalog_satellite_id": sc.catalog_satellite_id,
            "name": sc.name,
            "custom_id": sc.custom_id,
            "intl_designator": sc.intl_designator,
            "norad_id": sc.norad_id,
            "operator": sc.operator,
            "regime": sc.regime,
            "status": sc.status,
            "visibility": sc.visibility,
            "monitoring_enabled": sc.monitoring_enabled,
            "last_a_km": sc.last_a_km,
            "last_alt_km": sc.last_alt_km,
            "last_inc_deg": sc.last_inc_deg,
            "last_ecc": sc.last_ecc,
            "last_obs": sc.last_obs_date,
            "last_obs_date": sc.last_obs_date,
            "mission_metadata": sc.mission_metadata,
            "config_json": sc.config_json,
            "history": history,
            "events": events,
            "forecast": latest_forecast,
            "reason": forecast_reason,
            "model_version": model_version,
            "omm": omm_dict,
            "notes": sc.config_json.get("notes", []),
            "created_at": sc.created_at,
            "updated_at": sc.updated_at,
        }

    @staticmethod
    def update_spacecraft(db: Session, sc: Spacecraft, req: SpacecraftUpdateRequest) -> Spacecraft:
        """Update spacecraft fields."""
        if req.name is not None:
            sc.name = req.name.strip()
        if req.operator is not None:
            sc.operator = req.operator.strip()
        if req.regime is not None:
            sc.regime = req.regime.strip()
        if req.status is not None:
            sc.status = req.status.strip()
        if req.monitoring_enabled is not None:
            sc.monitoring_enabled = req.monitoring_enabled
        if req.visibility is not None:
            sc.visibility = req.visibility
        if req.mission_metadata is not None:
            sc.mission_metadata = req.mission_metadata
        if req.config_json is not None:
            sc.config_json = req.config_json

        sc.updated_at = utcnow()
        db.commit()
        db.refresh(sc)
        return sc

    @staticmethod
    def delete_spacecraft(db: Session, sc: Spacecraft) -> None:
        """Delete spacecraft and cascade associated records."""
        db.delete(sc)
        db.commit()


spacecraft_service = SpacecraftService()
