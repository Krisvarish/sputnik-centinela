"""
End-to-end tests for Spacecraft registration, historical orbital file upload,
asynchronous worker processing, and telemetry validation.
"""
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sqlalchemy.pool import StaticPool
from centinela.database import Base, get_db
from centinela.app import create_app
from centinela.models import UserProfile, Organization, OrgMembership, Spacecraft, DataImport, OrbitalRecord
from centinela.auth.jwt import create_access_token
from centinela.workers.handlers import handle_import_validation


@pytest.fixture
def app_env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine)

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

    # Create Org and User
    user = UserProfile(id="user-op-1", email="operator@aerotrack.com")
    org = Organization(id="org-aerotrack", name="AeroTrack Corp", slug="aerotrack", created_by=user.id)
    mem = OrgMembership(org_id=org.id, user_id=user.id, role="operator")
    db.add_all([user, org, mem])
    db.commit()

    token = create_access_token(user.id, email=user.email)
    yield client, db, token, org, user
    db.close()


def test_spacecraft_registration_and_duplicate_rejection(app_env):
    client, db, token, org, user = app_env
    headers = {"Authorization": f"Bearer {token}"}

    # Register Spacecraft
    payload = {
        "name": "Aerotrack-1",
        "custom_id": "AT-1",
        "org_id": org.id,
        "regime": "LEO",
        "operator": "AeroTrack Inc",
        "mission_metadata": {"bus_mass_kg": 150, "sensor": "Optical Multispectral"},
    }
    resp = client.post("/api/v1/spacecraft", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Aerotrack-1"
    assert data["custom_id"] == "AT-1"
    sc_id = data["id"]

    # Duplicate registration in same org MUST fail 409
    resp_dup = client.post("/api/v1/spacecraft", json=payload, headers=headers)
    assert resp_dup.status_code == 409
    assert "already registered" in resp_dup.json()["detail"].lower()

    # Retrieve spacecraft
    resp_get = client.get(f"/api/v1/spacecraft/{sc_id}", headers=headers)
    assert resp_get.status_code == 200
    assert resp_get.json()["name"] == "Aerotrack-1"


def test_spacecraft_file_upload_and_worker_processing_e2e(app_env):
    client, db, token, org, user = app_env
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Register Spacecraft
    sc = Spacecraft(id="sc-orbit-1", org_id=org.id, name="OrbitEye-1", custom_id="OE-1", regime="LEO")
    db.add(sc)
    db.commit()

    # 2. Prepare 30 days of synthetic TLE observations
    tle_content = """1 25544U 98067A   24001.50000000  .00008412  00000-0  59124-3 0  9991
2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537
1 25544U 98067A   24002.50000000  .00008412  00000-0  59124-3 0  9992
2 25544  51.6416 248.0000 0006703 131.0000 325.0288 15.72125391563536
1 25544U 98067A   24003.50000000  .00008412  00000-0  59124-3 0  9993
2 25544  51.6416 248.5000 0006703 131.5000 325.0288 15.72125391563536
"""

    # 3. Upload file via API
    files = {"file": ("orbit_history.tle", io.BytesIO(tle_content.encode("utf-8")), "text/plain")}
    resp_upload = client.post(
        f"/api/v1/spacecraft/{sc.id}/imports",
        files=files,
        data={"declared_format": "tle"},
        headers=headers,
    )
    assert resp_upload.status_code == 202
    import_data = resp_upload.json()
    import_id = import_data["id"]
    job_id = import_data["job_id"]
    assert import_data["status"] == "pending"

    # 4. Execute the background worker handler
    result = handle_import_validation(db, {"import_id": import_id})
    assert result["success"] is True

    # 5. Check import status & validation report
    resp_status = client.get(f"/api/v1/imports/{import_id}", headers=headers)
    assert resp_status.status_code == 200
    assert resp_status.json()["status"] in ("succeeded", "partially_succeeded")

    resp_val = client.get(f"/api/v1/imports/{import_id}/validation", headers=headers)
    assert resp_val.status_code == 200
    val_report = resp_val.json()["validation"]
    assert val_report["valid_records"] >= 3

    # 6. Check persisted orbital records on spacecraft
    records = db.query(OrbitalRecord).filter(OrbitalRecord.spacecraft_id == sc.id).all()
    assert len(records) >= 3
    assert records[0].a_km > 6700
    assert abs(records[0].inc_deg - 51.6416) < 0.01

    # 7. Check spacecraft detail returns updated kinematics and history
    resp_sc = client.get(f"/api/v1/spacecraft/{sc.id}", headers=headers)
    assert resp_sc.status_code == 200
    sc_detail = resp_sc.json()
    assert sc_detail["last_a_km"] is not None
    assert len(sc_detail["history"]) >= 3

    # 8. Check /api/v1/satellites/{sc.id} resolves private spacecraft dossier and SGP4 trajectory
    assert client.get(f"/api/v1/satellites/{sc.id}").status_code == 401
    resp_sat = client.get(f"/api/v1/satellites/{sc.id}", headers=headers)
    assert resp_sat.status_code == 200
    sat_detail = resp_sat.json()
    assert sat_detail["is_private"] is True
    assert sat_detail["last_obs"] is not None
    assert sat_detail["omm"] is not None
    assert len(sat_detail["history"]) >= 3

    resp_traj = client.get(f"/api/v1/satellites/{sc.id}/trajectory?samples=60", headers=headers)
    assert resp_traj.status_code == 200
    traj_data = resp_traj.json()
    assert traj_data["propagation_available"] is True
    assert len(traj_data["samples"]) == 60


def test_upload_processed_inline_when_worker_disabled(app_env, monkeypatch):
    from centinela.config import settings
    from centinela.models import MonitoringJob

    client, db, token, org, user = app_env
    headers = {"Authorization": f"Bearer {token}"}

    # Register Spacecraft
    sc = Spacecraft(id="sc-noworker-1", org_id=org.id, name="NoWorkerSat", custom_id="NW-1", regime="LEO")
    db.add(sc)
    db.commit()

    # Disable separate background worker (Free tier single-service mode)
    monkeypatch.setattr(settings, "WORKER_ENABLED", False)

    tle_content = """1 25544U 98067A   24001.50000000  .00008412  00000-0  59124-3 0  9991
2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537
1 25544U 98067A   24002.50000000  .00008412  00000-0  59124-3 0  9992
2 25544  51.6416 248.0000 0006703 131.0000 325.0288 15.72125391563536
1 25544U 98067A   24003.50000000  .00008412  00000-0  59124-3 0  9993
2 25544  51.6416 248.5000 0006703 131.5000 325.0288 15.72125391563536
"""

    # 1. Unauthenticated request must still fail with 401 (auth check preserved)
    files = {"file": ("orbit.tle", io.BytesIO(tle_content.encode("utf-8")), "text/plain")}
    resp_noauth = client.post(f"/api/v1/spacecraft/{sc.id}/imports", files=files)
    assert resp_noauth.status_code == 401

    # 2. Authenticated operator request processes inline without needing a separate worker
    files2 = {"file": ("orbit.tle", io.BytesIO(tle_content.encode("utf-8")), "text/plain")}
    resp_upload = client.post(
        f"/api/v1/spacecraft/{sc.id}/imports",
        files=files2,
        data={"declared_format": "tle"},
        headers=headers,
    )
    assert resp_upload.status_code == 202
    data = resp_upload.json()
    assert data["status"] in ("succeeded", "partially_succeeded")
    assert data["validation_summary"]["valid_records"] >= 3

    # 3. Verify DataImport and OrbitalRecords persisted with no orphaned MonitoringJob
    imports = db.query(DataImport).filter(DataImport.spacecraft_id == sc.id).all()
    assert len(imports) == 1

    records = db.query(OrbitalRecord).filter(OrbitalRecord.spacecraft_id == sc.id).all()
    assert len(records) >= 3

    jobs = db.query(MonitoringJob).filter(MonitoringJob.spacecraft_id == sc.id).all()
    assert len(jobs) == 0
