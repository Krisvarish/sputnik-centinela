"""
Multi-tenant isolation security tests.
Verifies that one organisation cannot read, modify, delete, or download another organisation's resources.
"""
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sqlalchemy.pool import StaticPool
from centinela.database import Base, get_db
from centinela.app import create_app
from centinela.models import (
    UserProfile,
    Organization,
    OrgMembership,
    Spacecraft,
    DataImport,
    OrbitalRecord,
    MonitoringJob,
    utcnow,
)
from centinela.auth.jwt import create_access_token
from centinela.services.storage_service import storage_service


@pytest.fixture
def tenancy_setup():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys = ON")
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

    # Create Org A with User A
    user_a = UserProfile(id="user-a", email="alice@orga.com", display_name="Alice")
    org_a = Organization(id="org-a", name="Organization A", slug="org-a", created_by=user_a.id)
    mem_a = OrgMembership(org_id=org_a.id, user_id=user_a.id, role="owner")
    db.add_all([user_a, org_a, mem_a])

    # Create Org B with User B
    user_b = UserProfile(id="user-b", email="bob@orgb.com", display_name="Bob")
    org_b = Organization(id="org-b", name="Organization B", slug="org-b", created_by=user_b.id)
    mem_b = OrgMembership(org_id=org_b.id, user_id=user_b.id, role="owner")
    db.add_all([user_b, org_b, mem_b])
    db.commit()

    # Spacecraft A owned by Org A
    sc_a = Spacecraft(id="sc-a", org_id=org_a.id, name="Sat A", custom_id="SAT-A", regime="LEO")
    # Spacecraft B owned by Org B
    sc_b = Spacecraft(id="sc-b", org_id=org_b.id, name="Sat B", custom_id="SAT-B", regime="LEO")
    db.add_all([sc_a, sc_b])
    db.commit()

    token_a = create_access_token(user_a.id, email=user_a.email)
    token_b = create_access_token(user_b.id, email=user_b.email)

    yield client, db, token_a, token_b, sc_a, sc_b, org_a, org_b
    db.close()


def test_cross_tenant_spacecraft_read_blocked(tenancy_setup):
    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # User A can read Spacecraft A
    resp = client.get(f"/api/v1/spacecraft/{sc_a.id}", headers={"Authorization": f"Bearer {token_a}"})
    assert resp.status_code == 200
    assert resp.json()["id"] == sc_a.id

    # User A CANNOT read Spacecraft B (returns 404/403, preventing resource discovery)
    resp_cross = client.get(f"/api/v1/spacecraft/{sc_b.id}", headers={"Authorization": f"Bearer {token_a}"})
    assert resp_cross.status_code in (403, 404)

    # User B CANNOT read Spacecraft A
    resp_cross2 = client.get(f"/api/v1/spacecraft/{sc_a.id}", headers={"Authorization": f"Bearer {token_b}"})
    assert resp_cross2.status_code in (403, 404)


def test_cross_tenant_spacecraft_update_and_delete_blocked(tenancy_setup):
    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # User B attempts to PATCH Spacecraft A
    resp_patch = client.patch(
        f"/api/v1/spacecraft/{sc_a.id}",
        json={"name": "Hacked Name"},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_patch.status_code in (403, 404)

    # User B attempts to DELETE Spacecraft A
    resp_delete = client.delete(
        f"/api/v1/spacecraft/{sc_a.id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_delete.status_code in (403, 404)

    # Verify Spacecraft A was NOT modified or deleted
    sc_a_check = db.query(Spacecraft).filter(Spacecraft.id == sc_a.id).first()
    assert sc_a_check is not None
    assert sc_a_check.name == "Sat A"


def test_cross_tenant_file_download_blocked(tenancy_setup):
    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # Store a private file belonging to Org A
    storage_key = storage_service.generate_storage_key(org_a.id, sc_a.id, "confidential_ephem.tle")
    storage_service.upload_file_bytes(storage_key, b"1 25544U...\n2 25544...")

    # User A can download Org A's file
    resp_a = client.get(
        f"/api/v1/storage/download?key={storage_key}",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert resp_a.status_code == 200
    assert resp_a.content.startswith(b"1 25544U")

    # User B CANNOT download Org A's file
    resp_b = client.get(
        f"/api/v1/storage/download?key={storage_key}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert resp_b.status_code == 403
    assert "access denied" in resp_b.json()["detail"].lower()


def test_cross_tenant_import_and_job_status_blocked(tenancy_setup):
    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # Create DataImport record for Org A
    imp_a = DataImport(
        org_id=org_a.id,
        spacecraft_id=sc_a.id,
        storage_key=f"org_{org_a.id}/sc_{sc_a.id}/test.tle",
        original_filename="test.tle",
        file_size_bytes=100,
        status="processing",
    )
    db.add(imp_a)
    db.commit()

    # User A can inspect Org A's import status
    resp_a = client.get(f"/api/v1/imports/{imp_a.id}", headers={"Authorization": f"Bearer {token_a}"})
    assert resp_a.status_code == 200

    # User B CANNOT inspect Org A's import status
    resp_b = client.get(f"/api/v1/imports/{imp_a.id}", headers={"Authorization": f"Bearer {token_b}"})
    assert resp_b.status_code in (403, 404)


def test_cross_tenant_fleet_isolation(tenancy_setup):
    from centinela.models.fleet import FleetItem
    from centinela.models.catalog import CatalogSatellite

    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # Add a public satellite to Org A's fleet
    cat_sat = CatalogSatellite(norad_id=99901, name="TestSat", regime="LEO")
    db.add(cat_sat)
    db.commit()

    item_a = FleetItem(org_id=org_a.id, catalog_satellite_id=cat_sat.id, notes="Org A Sat")
    db.add(item_a)
    db.commit()

    # User A can view Org A's fleet
    res_a = client.get(f"/api/v1/fleet?org_id={org_a.id}", headers={"Authorization": f"Bearer {token_a}"})
    assert res_a.status_code == 200
    assert len(res_a.json()) == 1

    # User B CANNOT view Org A's fleet
    res_b = client.get(f"/api/v1/fleet?org_id={org_a.id}", headers={"Authorization": f"Bearer {token_b}"})
    assert res_b.status_code == 403

    # Anonymous user CANNOT view Org A's fleet
    res_anon = client.get(f"/api/v1/fleet?org_id={org_a.id}")
    assert res_anon.status_code == 401

    # User B CANNOT export Org A's fleet
    res_exp_b = client.get(f"/api/v1/fleet/export?org_id={org_a.id}", headers={"Authorization": f"Bearer {token_b}"})
    assert res_exp_b.status_code == 403

    # User B CANNOT add item to Org A's fleet
    res_add_b = client.post(
        "/api/v1/fleet",
        json={"org_id": org_a.id, "catalog_satellite_id": cat_sat.id},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert res_add_b.status_code == 403

    # User B CANNOT add Org A's private spacecraft sc_a to User B's fleet
    res_add_sc = client.post(
        "/api/v1/fleet",
        json={"spacecraft_id": sc_a.id},
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert res_add_sc.status_code in (403, 404)

    # User B CANNOT delete Org A's fleet item
    res_del_b = client.delete(
        f"/api/v1/fleet/{item_a.id}?org_id={org_a.id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert res_del_b.status_code in (403, 404)

    # Verify item still exists in Org A's fleet
    assert db.query(FleetItem).filter(FleetItem.id == item_a.id).first() is not None


def test_storage_path_traversal_blocked(tenancy_setup):
    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # Directory traversal with ..
    res1 = client.get(
        f"/api/v1/storage/download?key=org_{org_a.id}/sc_{sc_a.id}/../../etc/passwd",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res1.status_code == 400

    # URL-encoded traversal
    res2 = client.get(
        f"/api/v1/storage/download?key=org_{org_a.id}/sc_{sc_a.id}/%2e%2e%2fpasswd",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res2.status_code == 400

    # Absolute path
    res3 = client.get(
        "/api/v1/storage/download?key=/etc/passwd",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res3.status_code == 400


def test_private_events_isolation(tenancy_setup):
    from centinela.models.anomaly import AnomalyEvent

    client, db, token_a, token_b, sc_a, sc_b, org_a, org_b = tenancy_setup

    # Create a private maneuver event for Spacecraft A
    ev_private = AnomalyEvent(
        spacecraft_id=sc_a.id,
        catalog_satellite_id=None,
        event_date="2024-03-01",
        prev_obs_date="2024-02-28",
        kind="orbit_raising",
        delta_a_km=15.0,
        dv_ms=8.5,
        z_score=4.2,
        confirmed=False,
        note="Secret maneuver",
    )
    db.add(ev_private)
    db.commit()

    # 1. Public event feed MUST NOT contain private spacecraft event
    res_pub1 = client.get("/api/v1/events")
    assert res_pub1.status_code == 200
    pub_ids = [e.get("id") for e in res_pub1.json() if "id" in e]
    assert ev_private.id not in pub_ids

    # 2. Legacy public event feed MUST NOT contain private spacecraft event
    res_pub2 = client.get("/api/events")
    assert res_pub2.status_code == 200
    legacy_ids = [e.get("id") for e in res_pub2.json() if "id" in e]
    assert ev_private.id not in legacy_ids

    # 3. Anonymous user CANNOT inspect private event
    res_anon = client.get(f"/api/v1/events/{ev_private.id}")
    assert res_anon.status_code == 401

    # 4. User B CANNOT inspect Org A's private event (returns 404 to avoid disclosure)
    res_b = client.get(f"/api/v1/events/{ev_private.id}", headers={"Authorization": f"Bearer {token_b}"})
    assert res_b.status_code == 404

    # 5. User A CAN inspect Org A's private event
    res_a = client.get(f"/api/v1/events/{ev_private.id}", headers={"Authorization": f"Bearer {token_a}"})
    assert res_a.status_code == 200
    assert res_a.json()["spacecraft_id"] == sc_a.id
    assert res_a.json()["kind"] == "orbit_raising"

    # 6. User B CANNOT acknowledge Org A's private event
    res_ack_b = client.post(
        f"/api/v1/events/{ev_private.id}/acknowledge",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert res_ack_b.status_code == 404

    # 7. User A CAN acknowledge Org A's private event
    res_ack_a = client.post(
        f"/api/v1/events/{ev_private.id}/acknowledge",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res_ack_a.status_code == 200
    assert res_ack_a.json()["status"] == "acknowledged"

    # 8. Public catalog events (spacecraft_id=None) are read-only for all users
    from centinela.models.catalog import CatalogSatellite
    cat_sat = CatalogSatellite(norad_id=25544, name="ISS (ZARYA)", regime="LEO", status="ok")
    db.add(cat_sat)
    db.commit()

    ev_public = AnomalyEvent(
        spacecraft_id=None,
        catalog_satellite_id=cat_sat.id,
        event_date="2024-03-02",
        prev_obs_date="2024-03-01",
        kind="orbit_raising",
        delta_a_km=2.0,
        dv_ms=1.1,
        z_score=7.5,
        confirmed=False,
        note="Public observation",
    )
    db.add(ev_public)
    db.commit()

    res_pub_ack = client.post(
        f"/api/v1/events/{ev_public.id}/acknowledge",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res_pub_ack.status_code == 403

    res_pub_patch = client.patch(
        f"/api/v1/events/{ev_public.id}",
        json={"review_state": "dismissed"},
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res_pub_patch.status_code == 403
