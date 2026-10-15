"""
Unit and regression tests for Phase 2:
1. Dynamic DB priority over static files for both /api/satellite and /api/v1/satellites
2. Orbital physics: exact Hohmann transfer vs first-order tangential delta-v
3. CSV ingestion validation: bounds checking, physical limits, TEME frame documentation
"""
import pytest
from datetime import datetime, timezone
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from centinela.app import create_app
from centinela.database import Base, get_db
from centinela.models.catalog import CatalogSatellite
from centinela.models.orbital_record import OrbitalRecord
from centinela.orbital.physics import (
    hohmann_transfer_dv_ms,
    first_order_tangential_dv_ms,
    dv_from_da_ms,
    circ_speed_ms,
    parse_tle_epoch_to_datetime,
)
from centinela.ingestion.parser import parse_csv_file_content


from sqlalchemy.pool import StaticPool

@pytest.fixture
def catalog_test_client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys = ON")
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    db = TestingSessionLocal()
    yield client, db
    db.close()


def test_dynamic_db_priority_over_static_files(catalog_test_client):
    """
    Ensure that when a satellite in the database is dynamically updated (e.g. via CelesTrak refresh),
    both legacy /api/satellite/{norad_id} and modern /api/v1/satellites/{norad_id} return the DB values,
    NOT the stale precomputed static JSON.
    """
    client, db = catalog_test_client

    # 1. Create satellite record in DB with dynamic values differing from static 100330.json
    sat = CatalogSatellite(
        norad_id=100330,
        name="DYNAMICALLY UPDATED TERRA",
        regime="LEO",
        status="ok",
        last_a_km=7085.123,
        last_alt_km=706.988,
        last_inc_deg=98.2,
        n_events=0,
    )
    db.add(sat)
    db.commit()

    # Add dynamic orbital records in DB
    rec1 = OrbitalRecord(
        catalog_satellite_id=sat.id,
        record_timestamp=datetime(2026, 10, 1, 12, 0, tzinfo=timezone.utc),
        source_epoch="26274.50000000",
        source_type="tle",
        provenance="celestrak",
        a_km=7085.123,
        inc_deg=98.2,
        ecc=0.0012,
        reference_frame="TEME/WGS-72",
    )
    db.add(rec1)
    db.commit()

    # 2. Check legacy route /api/satellite/100330
    res_legacy = client.get("/api/satellite/100330")
    assert res_legacy.status_code == 200
    legacy_data = res_legacy.json()
    assert legacy_data["name"] == "DYNAMICALLY UPDATED TERRA"
    assert legacy_data["last_a_km"] == 7085.123
    assert any(h["date"] == "2026-10-01" for h in legacy_data["history"])

    # 3. Check modern route /api/v1/satellites/100330
    res_v1 = client.get("/api/v1/satellites/100330")
    assert res_v1.status_code == 200
    v1_data = res_v1.json()
    assert v1_data["name"] == "DYNAMICALLY UPDATED TERRA"
    assert v1_data["last_a_km"] == 7085.123
    assert any(h["date"] == "2026-10-01" for h in v1_data["history"])


def test_hohmann_transfer_and_first_order_dv():
    """
    Test scientific accuracy:
    - For small circular delta_a (da << a), first_order_tangential_dv_ms and hohmann_transfer_dv_ms agree closely.
    - For large orbital shifts (e.g. LEO to GEO), exact two-impulse Hohmann physics calculates both burns.
    """
    r1 = 6778.135  # ~400 km LEO altitude
    r2 = 6788.135  # ~410 km LEO altitude (10 km raising)

    # First-order differential tangential impulse: dv = |da| * v_c / (2 * a)
    dv_approx = float(first_order_tangential_dv_ms(r1, 10.0))
    # Exact two-burn Hohmann transfer
    dv_hohmann = float(hohmann_transfer_dv_ms(r1, r2))

    # They should agree within 0.2% for small 10 km shift in LEO
    assert 5.0 < dv_approx < 6.0
    assert abs(dv_approx - dv_hohmann) / dv_hohmann < 0.005

    # Large transfer: LEO (r1=6778 km) to GEO (r2=42164 km)
    # Standard astrodynamics benchmark: ~3800 - 3950 m/s total delta-v
    leo_to_geo_dv = float(hohmann_transfer_dv_ms(6778.0, 42164.0))
    assert 3800.0 < leo_to_geo_dv < 4000.0

    # Ensure alias parity
    assert dv_from_da_ms(r1, 10.0) == first_order_tangential_dv_ms(r1, 10.0)


def test_parse_tle_epoch_datetime():
    # Test 2024 epoch day 1.0 -> 2024-01-01 00:00:00 UTC
    dt1 = parse_tle_epoch_to_datetime("24001.00000000")
    assert dt1 == datetime(2024, 1, 1, 0, 0, tzinfo=timezone.utc)

    # Test 1998 epoch day 200.5
    dt2 = parse_tle_epoch_to_datetime("98200.50000000")
    assert dt2.year == 1998


def test_csv_parser_validation_and_rejection():
    """Verify that unphysical orbital parameters are rejected with explicit row-level errors."""
    # 1. Empty CSV
    recs, errs = parse_csv_file_content("")
    assert len(recs) == 0
    assert any("empty" in e.lower() for e in errs)

    # 2. Missing mandatory columns
    recs, errs = parse_csv_file_content("datetime,mean_motion\n2024-01-01,15.5\n")
    assert len(recs) == 0
    assert any("missing mandatory columns" in e.lower() for e in errs)

    # 3. Unphysical values: negative mean motion, hyperbolic ecc (>=1), inclination > 180
    bad_csv = """datetime,inclination,eccentricity,mean_motion
2024-01-01 12:00:00,51.6,0.001,-1.5
2024-01-02 12:00:00,51.6,1.45,15.5
2024-01-03 12:00:00,210.0,0.001,15.5
2024-01-04 12:00:00,51.6,0.001,15.5
"""
    recs, errs = parse_csv_file_content(bad_csv)
    # 3 invalid rows dropped, 1 valid row accepted
    assert len(recs) == 1
    assert len(errs) == 3
    assert any("mean motion" in e.lower() for e in errs)
    assert any("eccentricity" in e.lower() for e in errs)
    assert any("inclination" in e.lower() for e in errs)
    assert recs[0]["mean_motion"] == 15.5
