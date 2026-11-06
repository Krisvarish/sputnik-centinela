"""
Catalog service managing public satellite records, search, metadata, and static file seeding.
"""
import json
import os
import time
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc, asc

from centinela.config import settings
from centinela.models.catalog import CatalogSatellite
from centinela.models.orbital_record import OrbitalRecord
from centinela.models.forecast import ForecastRun, ForecastPoint
from centinela.models.anomaly import AnomalyEvent
from centinela.models.base import utcnow
from centinela.orbital.omm import synthesize_omm_from_elements

_file_cache: Dict[str, Tuple[float, Any]] = {}
CACHE_TTL = 300.0


def _load_static_json(rel_path: str) -> Optional[Any]:
    now = time.time()
    hit = _file_cache.get(rel_path)
    if hit and now - hit[0] < CACHE_TTL:
        return hit[1]

    path = settings.DATA_DIR / rel_path
    if not path.exists():
        # Fallback to deploy/data
        path = settings.REPO_ROOT / "deploy" / "data" / rel_path
        if not path.exists():
            return None

    try:
        with open(path, "r", encoding="utf-8") as f:
            obj = json.load(f)
            _file_cache[rel_path] = (now, obj)
            return obj
    except Exception:
        return None


class CatalogService:
    @staticmethod
    def seed_from_static_files(db: Session, limit: Optional[int] = None) -> int:
        """
        Seed PostgreSQL CatalogSatellite table from existing precomputed index.json.
        Ensures the database becomes the persistent system of record.
        """
        idx = _load_static_json("index.json") or []
        if not idx:
            return 0

        existing_norad_ids = {
            r[0] for r in db.query(CatalogSatellite.norad_id).all()
        }

        seeded = 0
        items_to_process = idx[:limit] if limit else idx
        to_add = []

        for item in items_to_process:
            nid = int(item["norad_id"])
            if nid in existing_norad_ids:
                continue

            sat = CatalogSatellite(
                norad_id=nid,
                name=item["name"],
                intl_designator=item.get("intl_designator"),
                regime=item.get("regime", "OTHER"),
                status=item.get("status", "ok"),
                last_a_km=item.get("last_a_km"),
                last_alt_km=item.get("last_alt_km"),
                last_inc_deg=item.get("last_inc_deg"),
                n_events=item.get("n_events", 0),
                source="spacetrack",
                source_updated_at=utcnow(),
                metadata_json=item,
            )
            to_add.append(sat)
            existing_norad_ids.add(nid)
            seeded += 1

        if to_add:
            db.bulk_save_objects(to_add)
            db.commit()

        return seeded

    @staticmethod
    def get_meta(db: Session) -> Dict[str, Any]:
        """Get model version, evaluation metrics, and limitations."""
        n_db_sats = db.query(CatalogSatellite).count()
        if n_db_sats < 400:
            CatalogService.seed_from_static_files(db)
            n_db_sats = db.query(CatalogSatellite).count()

        meta_data = _load_static_json("meta.json") or {}
        if n_db_sats > 0:
            meta_data["n_satellites"] = n_db_sats
        elif "n_satellites" not in meta_data:
            idx = _load_static_json("index.json") or []
            meta_data["n_satellites"] = len(idx)
        return meta_data

    @staticmethod
    def get_stats(db: Session) -> Dict[str, Any]:
        """Aggregate catalog counts, regimes, event statistics."""
        n_db_sats = db.query(CatalogSatellite).count()
        if n_db_sats < 400:
            CatalogService.seed_from_static_files(db)

        sats = db.query(CatalogSatellite).all()
        if not sats:
            # Fall back to static files if DB not yet seeded
            idx = _load_static_json("index.json") or []
            meta_data = _load_static_json("meta.json") or {}
            regimes: Dict[str, int] = {}
            statuses: Dict[str, int] = {}
            events_count = 0
            with_events = 0
            for s in idx:
                r = s.get("regime", "OTHER")
                regimes[r] = regimes.get(r, 0) + 1
                st = s.get("status", "ok")
                statuses[st] = statuses.get(st, 0) + 1
                nev = s.get("n_events", 0)
                if nev > 0:
                    with_events += 1
                    events_count += nev

            return {
                "total_satellites": len(idx),
                "regimes": regimes,
                "status": statuses,
                "satellites_with_events": with_events,
                "total_events": events_count,
                "model_version": meta_data.get("model_version", "sputnik-centinela-v3"),
                "generated_utc": meta_data.get("generated_utc", ""),
                "evaluation": meta_data.get("evaluation", {}),
                "limitations": meta_data.get("limitations", ""),
            }

        regimes: Dict[str, int] = {}
        statuses: Dict[str, int] = {}
        events_count = 0
        with_events = 0

        for s in sats:
            regimes[s.regime] = regimes.get(s.regime, 0) + 1
            statuses[s.status] = statuses.get(s.status, 0) + 1
            if s.n_events > 0:
                with_events += 1
                events_count += s.n_events

        meta_data = _load_static_json("meta.json") or {}
        return {
            "total_satellites": len(sats),
            "regimes": regimes,
            "status": statuses,
            "satellites_with_events": with_events,
            "total_events": events_count,
            "model_version": meta_data.get("model_version", "sputnik-centinela-v3"),
            "generated_utc": meta_data.get("generated_utc", ""),
            "evaluation": meta_data.get("evaluation", {}),
            "limitations": meta_data.get("limitations", ""),
        }

    @staticmethod
    def search_satellites(
        db: Session,
        q: str = "",
        regime: Optional[str] = None,
        has_events: Optional[bool] = None,
        status: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
        sort_by: str = "name",
        sort_dir: str = "asc",
    ) -> List[Dict[str, Any]]:
        """Search and filter public satellites."""
        # Query database
        query = db.query(CatalogSatellite)

        if regime and regime.upper() != "ALL":
            query = query.filter(CatalogSatellite.regime == regime.upper())

        if has_events is not None:
            if has_events:
                query = query.filter(CatalogSatellite.n_events > 0)
            else:
                query = query.filter(CatalogSatellite.n_events == 0)

        if status:
            query = query.filter(CatalogSatellite.status == status)

        q_clean = q.strip().lower()
        if q_clean:
            if q_clean.isdigit():
                query = query.filter(or_(
                    CatalogSatellite.norad_id == int(q_clean),
                    CatalogSatellite.name.ilike(f"%{q_clean}%")
                ))
            else:
                query = query.filter(CatalogSatellite.name.ilike(f"%{q_clean}%"))

        n_db = db.query(CatalogSatellite).count()
        if n_db < 400:
            CatalogService.seed_from_static_files(db)
            n_db = db.query(CatalogSatellite).count()

        # If DB has records, use DB query
        if n_db > 0:
            order_col = CatalogSatellite.name
            if sort_by == "norad_id":
                order_col = CatalogSatellite.norad_id
            elif sort_by == "altitude":
                order_col = CatalogSatellite.last_alt_km
            elif sort_by == "events":
                order_col = CatalogSatellite.n_events
            elif sort_by == "regime":
                order_col = CatalogSatellite.regime

            if sort_dir.lower() == "desc":
                query = query.order_by(desc(order_col))
            else:
                query = query.order_by(asc(order_col))

            if limit > 0:
                results = query.offset(offset).limit(limit).all()
            else:
                results = query.offset(offset).all()

            return [
                {
                    "id": s.id,
                    "norad_id": s.norad_id,
                    "name": s.name,
                    "intl_designator": s.intl_designator,
                    "regime": s.regime,
                    "status": s.status,
                    "last_a_km": s.last_a_km,
                    "last_alt_km": s.last_alt_km,
                    "last_inc_deg": s.last_inc_deg,
                    "n_events": s.n_events,
                }
                for s in results
            ]

        # Otherwise fallback to static index.json
        idx = _load_static_json("index.json") or []
        res = list(idx)
        if regime and regime.upper() != "ALL":
            res = [s for s in res if s.get("regime") == regime.upper()]
        if has_events is not None:
            if has_events:
                res = [s for s in res if s.get("n_events", 0) > 0]
            else:
                res = [s for s in res if s.get("n_events", 0) == 0]
        if status:
            res = [s for s in res if s.get("status") == status]
        if q_clean:
            res = [s for s in res if q_clean in s["name"].lower() or q_clean == str(s["norad_id"])]

        reverse = sort_dir.lower() == "desc"
        if sort_by == "name":
            res.sort(key=lambda s: s["name"], reverse=reverse)
        elif sort_by == "norad_id":
            res.sort(key=lambda s: int(s["norad_id"]), reverse=reverse)
        elif sort_by == "altitude":
            res.sort(key=lambda s: s.get("last_alt_km") or 0, reverse=reverse)
        elif sort_by == "events":
            res.sort(key=lambda s: s.get("n_events", 0), reverse=reverse)

        results = []
        for s in (res[offset : offset + limit] if limit > 0 else res[offset:]):
            item = dict(s)
            item.setdefault("id", str(item.get("norad_id")))
            results.append(item)
        return results

    @staticmethod
    def get_satellite_detail(db: Session, identifier: str) -> Optional[Dict[str, Any]]:
        """Retrieve full satellite record prioritizing database over static files."""
        # 1. Query database first by norad_id or UUID
        query = db.query(CatalogSatellite)
        if identifier.isdigit():
            sat = query.filter(CatalogSatellite.norad_id == int(identifier)).first()
        else:
            sat = query.filter(CatalogSatellite.id == identifier).first()

        norad_id = str(sat.norad_id) if sat else str(identifier)
        static_rec = _load_static_json(f"sat/{norad_id}.json")
        if static_rec and "events" in static_rec and static_rec["events"]:
            for e in static_rec["events"]:
                if "dv_ms" in e and e["dv_ms"] is not None:
                    e["dv_ms"] = abs(float(e["dv_ms"]))

        # If satellite exists in DB, prioritize DB as system of record
        if sat:
            # Build history from DB orbital records if present; fallback to static history
            db_records = sat.orbital_records
            if db_records:
                history = [
                    {"date": r.record_timestamp.strftime("%Y-%m-%d"), "a_km": r.a_km, "inc_deg": r.inc_deg}
                    for r in db_records[-60:]
                ]
            elif static_rec and "history" in static_rec:
                history = static_rec["history"]
            else:
                history = []

            # Build events from DB anomaly events if present; fallback to static events
            if sat.anomaly_events:
                events = [
                    {
                        "kind": ev.kind,
                        "date": ev.event_date,
                        "prev_obs_date": ev.prev_obs_date,
                        "delta_a_km": ev.delta_a_km,
                        "delta_inc_deg": ev.delta_inc_deg,
                        "dv_ms": abs(ev.dv_ms),
                        "z": ev.z_score,
                        "confirmed": ev.confirmed,
                        "note": ev.note,
                    }
                    for ev in sat.anomaly_events
                ]
            elif static_rec and "events" in static_rec:
                events = static_rec["events"]
            else:
                events = []

            # Build forecast from DB runs if present; fallback to static forecast
            latest_forecast = None
            if sat.forecast_runs:
                latest_run = sat.forecast_runs[0]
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
            elif static_rec and "forecast" in static_rec:
                latest_forecast = static_rec["forecast"]

            notes = sat.metadata_json.get("notes", []) if sat.metadata_json else []
            if not notes and static_rec and "notes" in static_rec:
                notes = static_rec["notes"]

            last_a = sat.last_a_km
            if last_a is None and static_rec and "last_a_km" in static_rec:
                last_a = static_rec["last_a_km"]
            elif last_a is None and history and isinstance(history[-1], dict) and history[-1].get("a_km") is not None:
                last_a = float(history[-1]["a_km"])
            elif last_a is None and sat.last_alt_km is not None:
                last_a = round(float(sat.last_alt_km) + 6378.135, 3)

            last_alt = sat.last_alt_km
            if last_alt is None and static_rec and "last_alt_km" in static_rec:
                last_alt = static_rec["last_alt_km"]
            elif last_alt is None and last_a is not None:
                last_alt = round(last_a - 6378.135, 3)

            last_inc = sat.last_inc_deg
            if last_inc is None and static_rec and "last_inc_deg" in static_rec:
                last_inc = static_rec["last_inc_deg"]
            elif last_inc is None and history and isinstance(history[-1], dict) and history[-1].get("inc_deg") is not None:
                last_inc = float(history[-1]["inc_deg"])

            last_ecc = sat.last_ecc
            if last_ecc is None and static_rec and "last_ecc" in static_rec:
                last_ecc = static_rec["last_ecc"]

            last_obs = static_rec.get("last_obs") if static_rec else None
            if not last_obs and history and isinstance(history[-1], dict):
                last_obs = history[-1].get("date")

            as_of = static_rec.get("as_of") if static_rec else None
            age_days = static_rec.get("age_days") if static_rec else None
            stale = static_rec.get("stale", False) if static_rec else False
            model_ver = static_rec.get("model_version", "sputnik-centinela-v3") if static_rec else "sputnik-centinela-v3"
            reason = sat.metadata_json.get("reason") if sat.metadata_json else (static_rec.get("reason") if static_rec else None)
            omm_data = (
                (sat.metadata_json.get("omm") if sat.metadata_json else None)
                or (static_rec.get("omm") if static_rec else None)
            )

            # Synthesize valid OMM mean elements if explicit OMM block is absent but physical elements exist
            if not omm_data and sat.status != "unsupported" and last_a and last_inc is not None:
                synthesized = synthesize_omm_from_elements(
                    norad_cat_id=sat.norad_id,
                    name=sat.name,
                    a_km=last_a,
                    inc_deg=last_inc,
                    ecc=last_ecc,
                    epoch=last_obs or as_of,
                    regime=sat.regime,
                    intl_designator=sat.intl_designator,
                )
                if synthesized:
                    omm_data = synthesized.to_dict()

            return {
                "id": sat.id,
                "norad_id": str(sat.norad_id),
                "name": sat.name,
                "regime": sat.regime,
                "status": sat.status,
                "reason": reason,
                "last_a_km": last_a,
                "last_alt_km": last_alt,
                "last_inc_deg": last_inc,
                "last_ecc": last_ecc,
                "history": history,
                "events": events,
                "forecast": latest_forecast,
                "notes": notes,
                "last_obs": last_obs,
                "as_of": as_of,
                "age_days": age_days,
                "stale": stale,
                "model_version": model_ver,
                "omm": omm_data,
            }

        # Fallback to static precomputed JSON if not present in DB
        if static_rec:
            if "last_inc_deg" not in static_rec or static_rec["last_inc_deg"] is None:
                hist = static_rec.get("history", [])
                if hist and isinstance(hist[-1], dict) and hist[-1].get("inc_deg") is not None:
                    static_rec["last_inc_deg"] = float(hist[-1]["inc_deg"])

            if not static_rec.get("omm") and static_rec.get("status") != "unsupported" and static_rec.get("last_a_km") and static_rec.get("last_inc_deg") is not None:
                synthesized = synthesize_omm_from_elements(
                    norad_cat_id=static_rec.get("norad_id", 0),
                    name=static_rec.get("name", ""),
                    a_km=static_rec.get("last_a_km"),
                    inc_deg=static_rec.get("last_inc_deg"),
                    ecc=static_rec.get("last_ecc"),
                    epoch=static_rec.get("last_obs") or static_rec.get("as_of"),
                    regime=static_rec.get("regime"),
                )
                if synthesized:
                    static_rec["omm"] = synthesized.to_dict()

            return static_rec

        return None

    @staticmethod
    def get_all_events(
        db: Session,
        limit: int = 100,
        regime: Optional[str] = None,
        kind: Optional[str] = None,
        norad_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve aggregated maneuver / orbit-change event feed."""
        events_list = []

        # Check DB first for public catalog events only (never leak private customer spacecraft)
        query = (
            db.query(AnomalyEvent)
            .join(CatalogSatellite, AnomalyEvent.catalog_satellite_id == CatalogSatellite.id)
            .filter(AnomalyEvent.spacecraft_id.is_(None))
        )
        if regime and regime.upper() != "ALL":
            query = query.filter(CatalogSatellite.regime == regime.upper())
        if norad_id and norad_id.isdigit():
            query = query.filter(CatalogSatellite.norad_id == int(norad_id))

        db_events = query.order_by(desc(AnomalyEvent.event_date)).limit(limit if limit > 0 else 500).all()

        if db_events:
            for ev in db_events:
                sat = ev.catalog_satellite
                name = sat.name if sat else f"NORAD-{sat.norad_id if sat else 'Unknown'}"
                reg = sat.regime if sat else "OTHER"
                nid = str(sat.norad_id) if sat else ""

                item = {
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
                    "norad_id": nid,
                    "name": name,
                    "regime": reg,
                    "last_alt_km": getattr(sat, "last_alt_km", None),
                }
                if kind and kind.lower() not in ev.kind.lower():
                    continue
                events_list.append(item)
            return events_list[:limit] if limit > 0 else events_list

        # Fallback to static data
        idx = _load_static_json("index.json") or []
        for s in idx:
            if s.get("n_events", 0) > 0:
                sat_rec = _load_static_json(f"sat/{s['norad_id']}.json")
                if sat_rec and "events" in sat_rec:
                    for ev in sat_rec["events"]:
                        item = dict(ev)
                        item["dv_ms"] = abs(float(item.get("dv_ms", 0.0)))
                        item["norad_id"] = s["norad_id"]
                        item["name"] = s["name"]
                        item["regime"] = s["regime"]
                        item["last_alt_km"] = s.get("last_alt_km")
                        item.setdefault("id", f"{item['norad_id']}-{item.get('date', 'unknown')}")
                        events_list.append(item)

        events_list.sort(key=lambda x: str(x.get("date", "")), reverse=True)

        if regime and regime.upper() != "ALL":
            events_list = [e for e in events_list if e.get("regime") == regime.upper()]
        if kind:
            k_lower = kind.lower()
            events_list = [e for e in events_list if k_lower in e.get("kind", "").lower()]
        if norad_id:
            events_list = [e for e in events_list if str(e.get("norad_id")) == str(norad_id)]

        return events_list[:limit] if limit > 0 else events_list


catalog_service = CatalogService()
