"""
Integration tests for /api/v1 routes, health, readiness, and fleet management.
"""
import pytest
from fastapi.testclient import TestClient

from centinela.app import create_app
from centinela.auth.jwt import create_access_token


@pytest.fixture
def client():
    app = create_app()
    return TestClient(app)


def test_health_and_readiness(client):
    # Liveness probe
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is True
    assert data["service"] == "Sputnik Centinela"
    assert data["data_dir_exists"] is True

    # Readiness probe
    resp_ready = client.get("/ready")
    assert resp_ready.status_code == 200
    ready_data = resp_ready.json()
    assert ready_data["ok"] is True
    assert ready_data["database_connected"] is True
    assert ready_data["storage_ready"] is True


def test_v1_catalog_routes(client):
    # List satellites
    resp = client.get("/api/v1/catalog/satellites?limit=10")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) == 10
    assert "norad_id" in items[0]
    assert "regime" in items[0]

    # Meta & stats
    meta = client.get("/api/v1/catalog/meta").json()
    assert "model_version" in meta
    assert meta["n_satellites"] == 445

    stats = client.get("/api/v1/catalog/stats").json()
    assert stats["total_satellites"] == 445
    assert stats["regimes"]["LEO"] == 256

    # Get single catalog satellite
    sat = client.get("/api/v1/catalog/satellites/100330").json()
    assert str(sat["norad_id"]) == "100330"
    assert sat["regime"] == "LEO"
    assert len(sat["history"]) > 0


def test_v1_satellite_intelligence(client):
    # History
    hist = client.get("/api/v1/satellites/100330/history?days=30").json()
    assert hist["regime"] == "LEO"
    assert len(hist["history"]) > 0

    # Forecasts
    fc = client.get("/api/v1/satellites/100330/forecasts").json()
    assert fc["supported"] is True
    assert "a_km" in fc["forecasts"]
    assert "7" in fc["forecasts"]["a_km"]
    assert fc["forecasts"]["a_km"]["7"]["point"] > 0

    # Anomalies
    anom = client.get("/api/v1/satellites/100330/anomalies").json()
    assert len(anom["events"]) >= 1
    assert anom["events"][0]["dv_ms"] >= 0.0

    # Trajectory
    traj = client.get("/api/v1/satellites/100330/trajectory").json()
    assert traj["last_a_km"] > 6000
    assert traj["reference_frame"] == "TEME / WGS-72 Mean Brouwer"


def test_v1_fleet_and_export(client):
    token = create_access_token("user-fleet-test", email="fleet@centinela.org")
    headers = {"Authorization": f"Bearer {token}"}

    # Add to fleet
    add_resp = client.post(
        "/api/v1/fleet",
        json={"norad_id": 100330, "notes": "Primary surveillance asset"},
        headers=headers,
    )
    assert add_resp.status_code == 201

    # Get fleet
    fleet_resp = client.get("/api/v1/fleet", headers=headers)
    assert fleet_resp.status_code == 200
    items = fleet_resp.json()
    assert len(items) >= 1
    item_id = items[0]["id"]

    # Export fleet report
    export_resp = client.get("/api/v1/fleet/export", headers=headers)
    assert export_resp.status_code == 200
    export_data = export_resp.json()
    assert export_data["total_spacecraft"] >= 1
    assert "100330" in export_data["watchlist_ids"]

    # Remove from fleet
    del_resp = client.delete(f"/api/v1/fleet/{item_id}", headers=headers)
    assert del_resp.status_code == 204


def test_runtime_config_endpoints_prevent_secret_leaks(client):
    """
    Ensure client-facing runtime configuration endpoints expose only public metadata
    and never leak server secrets, service-role keys, database credentials, or JWT signing secrets.
    """
    for endpoint in ("/api/v1/config/public", "/api/config"):
        resp = client.get(endpoint)
        assert resp.status_code == 200
        data = resp.json()

        # Required public fields
        assert "supabase_url" in data
        assert "supabase_key" in data
        assert "app_version" in data
        assert "worker_enabled" in data

        # String representation check to detect any nested/accidental leakage
        dumped = str(data).lower()
        forbidden_keywords = [
            "service_role",
            "supabase_service_role_key",
            "jwt_secret",
            "supabase_jwt_secret",
            "database_url",
            "postgres://",
            "postgresql://",
            "spacetrack_pass",
            "password",
            "private_key",
        ]
        for keyword in forbidden_keywords:
            assert keyword not in dumped, f"Sensitive secret '{keyword}' leaked in {endpoint} response!"
