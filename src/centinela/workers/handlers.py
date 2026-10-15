"""
Background job execution handlers for import validation, catalog refresh, and monitoring.
"""
from datetime import datetime, timezone
import json
import logging
from typing import Any, Dict
import pandas as pd
from sqlalchemy.orm import Session

from centinela.models.spacecraft import Spacecraft
from centinela.models.catalog import CatalogSatellite
from centinela.models.data_import import DataImport
from centinela.models.orbital_record import OrbitalRecord
from centinela.models.forecast import ForecastRun, ForecastPoint
from centinela.models.anomaly import AnomalyEvent
from centinela.services.storage_service import storage_service
from centinela.ingestion.parser import detect_and_parse_file
from centinela.orbital.series import process_raw_records_to_daily_series
from centinela.forecasting.engine import generate_forecast
from centinela.anomaly_detection.detector import detect_orbital_changes
from centinela.ingestion.celestrak import celestrak_client
from centinela.orbital.physics import parse_tle_epoch_to_datetime
from centinela.models.base import utcnow

logger = logging.getLogger(__name__)


def handle_import_validation(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Process uploaded orbital data file:
    1. Download from private storage
    2. Detect format & parse
    3. QA clean, filter spikes, calculate daily physical elements
    4. Persist orbital records
    5. Detect historical events/maneuvers
    6. Generate forecast runs with conformal intervals
    7. Update spacecraft kinematics and import validation summary
    """
    import_id = payload.get("import_id")
    data_import = db.query(DataImport).filter(DataImport.id == import_id).first()
    if not data_import:
        raise ValueError(f"DataImport {import_id} not found")

    spacecraft = db.query(Spacecraft).filter(Spacecraft.id == data_import.spacecraft_id).first()
    if not spacecraft:
        raise ValueError(f"Spacecraft {data_import.spacecraft_id} not found")

    data_import.status = "processing"
    db.commit()

    # 1. Download file content
    try:
        raw_bytes = storage_service.download_file_bytes(data_import.storage_key)
    except Exception as e:
        data_import.status = "failed"
        data_import.error_message = f"Could not read uploaded file from storage: {str(e)}"
        data_import.processed_at = utcnow()
        db.commit()
        return {"success": False, "error": data_import.error_message}

    # 2. Parse file content
    raw_records, detected_format, parse_errors = detect_and_parse_file(
        raw_bytes,
        declared_format=data_import.declared_format
    )
    data_import.detected_format = detected_format

    if not raw_records:
        data_import.status = "failed"
        err_msg = parse_errors[0] if parse_errors else "No valid orbital records could be parsed from file."
        data_import.error_message = err_msg
        data_import.validation_summary = {
            "total_records": 0,
            "valid_records": 0,
            "invalid_records": 0,
            "errors": parse_errors or [err_msg],
            "warnings": [],
            "notes": [],
        }
        data_import.processed_at = utcnow()
        db.commit()
        return {"success": False, "error": err_msg}

    # 3. Clean and build daily physical series
    daily_df, summary = process_raw_records_to_daily_series(
        raw_records,
        norad_id=spacecraft.norad_id or spacecraft.custom_id,
        name=spacecraft.name,
    )
    summary["errors"].extend(parse_errors)

    # 4. Persist valid orbital records (avoid duplicate timestamps)
    existing_timestamps = {
        r[0] for r in db.query(OrbitalRecord.record_timestamp)
        .filter(OrbitalRecord.spacecraft_id == spacecraft.id)
        .all()
    }

    records_to_add = []
    for _, row in daily_df.iterrows():
        ts = pd.Timestamp(row["date"]).to_pydatetime()
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)

        if ts not in existing_timestamps:
            rec = OrbitalRecord(
                spacecraft_id=spacecraft.id,
                import_id=data_import.id,
                record_timestamp=ts,
                source_epoch=str(row["date"]),
                source_type=detected_format,
                provenance="customer_upload",
                a_km=float(row["a_km"]),
                alt_km=float(row["a_km"]) - 6378.135,
                inc_deg=float(row["inc_deg"]),
                ecc=float(row["ecc"]),
                bstar=float(row.get("bstar", 0.0)),
                ndot=float(row.get("ndot", 0.0)),
                ecx=float(row.get("ecx", 0.0)),
                ecy=float(row.get("ecy", 0.0)),
            )
            records_to_add.append(rec)
            existing_timestamps.add(ts)

    if records_to_add:
        db.bulk_save_objects(records_to_add)
        db.commit()

    # 5. Update Spacecraft latest kinematics
    if not daily_df.empty:
        last_row = daily_df.iloc[-1]
        spacecraft.last_a_km = float(last_row["a_km"])
        spacecraft.last_alt_km = float(last_row["a_km"]) - 6378.135
        spacecraft.last_inc_deg = float(last_row["inc_deg"])
        spacecraft.last_ecc = float(last_row["ecc"])
        spacecraft.last_obs_date = str(last_row["date"])

        # Determine regime
        if len(daily_df) >= 7:
            from centinela.orbital.physics import op
            tail = daily_df.tail(14)
            reg_info = op.classify_regime(tail["a_km"].median(), tail["ecc"].median(), tail["inc_deg"].median())
            spacecraft.regime = reg_info["regime"]
            summary["regime_detected"] = spacecraft.regime

    # 6. Detect Events & Maneuvers
    events = detect_orbital_changes(daily_df, regime=spacecraft.regime)
    for ev in events:
        # Avoid duplicate events on same date
        existing_ev = (
            db.query(AnomalyEvent)
            .filter(
                AnomalyEvent.spacecraft_id == spacecraft.id,
                AnomalyEvent.event_date == ev["date"]
            )
            .first()
        )
        if not existing_ev:
            anomaly = AnomalyEvent(
                spacecraft_id=spacecraft.id,
                event_date=ev["date"],
                prev_obs_date=ev["prev_obs_date"],
                kind=ev["kind"],
                shift=ev.get("shift", 0.0),
                delta_a_km=ev.get("delta_a_km", 0.0),
                delta_inc_deg=ev.get("delta_inc_deg", 0.0),
                dv_ms=abs(float(ev.get("dv_ms", 0.0))),
                z_score=float(ev.get("z", 0.0)),
                confirmed=bool(ev.get("confirmed", True)),
                note=ev.get("note", ""),
                detection_method="causal_mad_v3",
            )
            db.add(anomaly)
    db.commit()

    # 7. Generate Forecast Runs
    forecast_result = generate_forecast(daily_df, regime=spacecraft.regime)
    if forecast_result.get("supported"):
        forecast_run = ForecastRun(
            spacecraft_id=spacecraft.id,
            model_name="sputnik-centinela-v3",
            model_version="3.0",
            status="ok",
            origin_date=str(forecast_result.get("origin")),
            age_days=int(forecast_result.get("age_days", 0)),
            stale=bool(forecast_result.get("stale", False)),
            notes=forecast_result.get("notes", []),
            generated_at=utcnow(),
        )
        db.add(forecast_run)
        db.commit()
        db.refresh(forecast_run)

        # Store forecast points
        forecast_data = forecast_result.get("forecasts", {})
        for tg, horizons in forecast_data.items():
            for h_str, h_data in horizons.items():
                pt = ForecastPoint(
                    forecast_run_id=forecast_run.id,
                    target_variable=tg,
                    horizon_days=int(h_str),
                    point_estimate=float(h_data["point"]),
                    baseline_estimate=float(h_data["baseline"]),
                    baseline_name=h_data.get("baseline_name", "persist"),
                    ml_correction=float(h_data.get("ml_correction", 0.0)),
                    ml_used=bool(h_data.get("ml_used", False)),
                    interval_lo=float(h_data["lo"]) if h_data.get("lo") is not None else None,
                    interval_hi=float(h_data["hi"]) if h_data.get("hi") is not None else None,
                    confidence_level=0.90,
                )
                db.add(pt)
        db.commit()

    # Finalize DataImport status
    has_warnings = bool(summary.get("warnings") or summary.get("errors"))
    data_import.status = "partially_succeeded" if has_warnings and summary["valid_records"] > 0 else "succeeded"
    data_import.validation_summary = summary
    data_import.processed_at = utcnow()
    db.commit()

    return {
        "success": True,
        "import_id": data_import.id,
        "status": data_import.status,
        "records_imported": len(records_to_add),
        "events_detected": len(events),
        "forecast_supported": bool(forecast_result.get("supported")),
    }


def handle_catalog_refresh(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Refresh public catalog satellites from CelesTrak.
    """
    norad_id = payload.get("norad_id")
    refreshed_count = 0

    if norad_id:
        targets = [db.query(CatalogSatellite).filter(CatalogSatellite.norad_id == norad_id).first()]
    else:
        # Refresh first 20 catalog satellites or configured subset
        limit = payload.get("limit", 20)
        targets = db.query(CatalogSatellite).limit(limit).all()

    for sat in targets:
        if not sat:
            continue
        try:
            tle_data = celestrak_client.fetch_tle_by_norad(sat.norad_id)
            if tle_data and tle_data.get("valid"):
                sat.name = tle_data.get("name") or sat.name
                sat.last_a_km = tle_data.get("a_km")
                sat.last_alt_km = tle_data.get("alt_km")
                sat.last_inc_deg = tle_data.get("inc_deg")
                sat.last_ecc = tle_data.get("ecc")
                sat.source_updated_at = utcnow()

                # Persist new OrbitalRecord with WGS-72 Brouwer SMA
                epoch_str = tle_data.get("epoch")
                epoch_dt = parse_tle_epoch_to_datetime(epoch_str) if epoch_str else utcnow()

                existing_rec = db.query(OrbitalRecord).filter(
                    OrbitalRecord.catalog_satellite_id == sat.id,
                    OrbitalRecord.record_timestamp == epoch_dt
                ).first()
                if not existing_rec:
                    rec = OrbitalRecord(
                        catalog_satellite_id=sat.id,
                        record_timestamp=epoch_dt,
                        source_epoch=epoch_str,
                        source_type="tle",
                        provenance="celestrak",
                        a_km=tle_data["a_km"],
                        alt_km=tle_data.get("alt_km"),
                        inc_deg=tle_data["inc_deg"],
                        ecc=tle_data["ecc"],
                        raan_deg=tle_data.get("raan_deg"),
                        argp_deg=tle_data.get("argp_deg"),
                        mean_anomaly_deg=tle_data.get("mean_anomaly_deg"),
                        mean_motion=tle_data.get("mean_motion_rev_day"),
                        bstar=tle_data.get("bstar"),
                        reference_frame="TEME/WGS-72",
                        time_system="UTC",
                    )
                    db.add(rec)

                refreshed_count += 1
        except Exception as e:
            logger.warning(f"Failed to refresh catalog satellite {sat.norad_id}: {e}")

    db.commit()
    return {"refreshed_satellites": refreshed_count}


def handle_monitoring_check(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Periodic check across active monitored spacecraft.
    """
    spacecraft_id = payload.get("spacecraft_id")
    query = db.query(Spacecraft).filter(Spacecraft.monitoring_enabled == True)
    if spacecraft_id:
        query = query.filter(Spacecraft.id == spacecraft_id)

    monitored = query.all()
    checked_count = len(monitored)

    return {"monitored_spacecraft_checked": checked_count}


JOB_HANDLERS = {
    "import_validation": handle_import_validation,
    "catalog_refresh": handle_catalog_refresh,
    "monitoring_check": handle_monitoring_check,
}
