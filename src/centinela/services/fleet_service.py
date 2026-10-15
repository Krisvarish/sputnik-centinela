"""
Fleet service managing watchlists and fleet persistence.
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_

from centinela.models.fleet import FleetItem
from centinela.models.catalog import CatalogSatellite
from centinela.models.spacecraft import Spacecraft
from centinela.schemas.fleet import FleetItemCreate, FleetExportReport
from centinela.models.base import utcnow


class FleetService:
    @staticmethod
    def get_fleet_items(
        db: Session,
        user_id: Optional[str] = None,
        org_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Retrieve fleet items for a user or organization."""
        query = db.query(FleetItem)
        if org_id:
            query = query.filter(FleetItem.org_id == org_id)
        elif user_id:
            query = query.filter(FleetItem.user_id == user_id)
        else:
            return []

        items = query.order_by(FleetItem.created_at.desc()).all()
        results = []
        for item in items:
            sat_info = None
            if item.catalog_satellite:
                cs = item.catalog_satellite
                sat_info = {
                    "type": "catalog",
                    "norad_id": str(cs.norad_id),
                    "name": cs.name,
                    "regime": cs.regime,
                    "status": cs.status,
                    "last_alt_km": cs.last_alt_km,
                    "n_events": cs.n_events,
                }
            elif item.spacecraft:
                sc = item.spacecraft
                sat_info = {
                    "type": "private_spacecraft",
                    "id": sc.id,
                    "name": sc.name,
                    "custom_id": sc.custom_id,
                    "norad_id": str(sc.norad_id) if sc.norad_id else sc.custom_id,
                    "regime": sc.regime,
                    "status": sc.status,
                    "last_alt_km": sc.last_alt_km,
                    "n_events": len(sc.anomaly_events),
                }

            results.append({
                "id": item.id,
                "user_id": item.user_id,
                "org_id": item.org_id,
                "catalog_satellite_id": item.catalog_satellite_id,
                "spacecraft_id": item.spacecraft_id,
                "notes": item.notes,
                "created_at": item.created_at,
                "satellite_info": sat_info,
            })

        return results

    @staticmethod
    def add_to_fleet(
        db: Session,
        req: FleetItemCreate,
        user_id: str,
        org_id: Optional[str] = None
    ) -> FleetItem:
        """Add a public satellite or private spacecraft to fleet watchlist."""
        # Find catalog satellite if norad_id provided
        cat_id = req.catalog_satellite_id
        if not cat_id and req.norad_id:
            cat_sat = db.query(CatalogSatellite).filter(CatalogSatellite.norad_id == req.norad_id).first()
            if not cat_sat:
                from centinela.services.catalog_service import catalog_service
                detail = catalog_service.get_satellite_detail(db, str(req.norad_id))
                if detail:
                    cat_sat = CatalogSatellite(
                        norad_id=req.norad_id,
                        name=detail.get("name", f"NORAD-{req.norad_id}"),
                        regime=detail.get("regime", "OTHER"),
                        status=detail.get("status", "ok"),
                        last_a_km=detail.get("last_a_km"),
                        last_alt_km=detail.get("last_alt_km"),
                        n_events=len(detail.get("events", [])),
                    )
                    db.add(cat_sat)
                    db.commit()
                    db.refresh(cat_sat)
            if cat_sat:
                cat_id = cat_sat.id

        if not cat_id and not req.spacecraft_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Must specify valid catalog_satellite_id (or norad_id) or spacecraft_id"
            )

        if req.spacecraft_id:
            from centinela.auth.dependencies import verify_org_role
            sc = db.query(Spacecraft).filter(Spacecraft.id == req.spacecraft_id).first()
            if not sc:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Spacecraft not found")
            if org_id and sc.org_id != org_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot add another organization's spacecraft to fleet"
                )
            if not org_id:
                # Adding private spacecraft to personal fleet requires membership in that org
                verify_org_role(sc.org_id, user_id, "viewer", db)

        # Check existing item to prevent duplicate
        query = db.query(FleetItem)
        if org_id:
            query = query.filter(FleetItem.org_id == org_id)
        else:
            query = query.filter(FleetItem.user_id == user_id)

        if cat_id:
            query = query.filter(FleetItem.catalog_satellite_id == cat_id)
        elif req.spacecraft_id:
            query = query.filter(FleetItem.spacecraft_id == req.spacecraft_id)

        existing = query.first()
        if existing:
            return existing

        item = FleetItem(
            user_id=user_id if not org_id else None,
            org_id=org_id,
            catalog_satellite_id=cat_id,
            spacecraft_id=req.spacecraft_id,
            notes=req.notes,
        )
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    @staticmethod
    def remove_from_fleet(db: Session, item_id: str, user_id: str, org_id: Optional[str] = None) -> bool:
        """Remove item from fleet with verified ownership."""
        from centinela.auth.dependencies import verify_org_role

        item = db.query(FleetItem).filter(FleetItem.id == item_id).first()
        if not item:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fleet item not found")

        if item.org_id:
            # Item belongs to an organization: caller must be operator in that org
            verify_org_role(item.org_id, user_id, "operator", db)
        else:
            # Item belongs to a personal fleet: caller must be the creator
            if item.user_id != user_id:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fleet item not found")

        db.delete(item)
        db.commit()
        return True

    @staticmethod
    def export_fleet_report(
        db: Session,
        user_id: Optional[str] = None,
        org_id: Optional[str] = None
    ) -> FleetExportReport:
        """Export comprehensive fleet report."""
        items = FleetService.get_fleet_items(db, user_id=user_id, org_id=org_id)
        watchlist_ids = [
            it["satellite_info"]["norad_id"]
            for it in items
            if it.get("satellite_info") and "norad_id" in it["satellite_info"]
        ]

        return FleetExportReport(
            exported_at=utcnow().strftime("%Y-%m-%d %H:%M:%S UTC"),
            total_spacecraft=len(items),
            watchlist_ids=watchlist_ids,
            items=items,
            system_version="sputnik-centinela-v3.1",
        )


fleet_service = FleetService()
