"""
Unit tests for API robustness, data directory resolution, delta-v normalization,
catalog statistics, and TLE validation.
"""
import os
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "deploy"))

from fastapi.testclient import TestClient
import app


def test_api_health_and_data_dir():
    client = TestClient(app.app)
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["data_dir_exists"] is True
    assert "index.json" in os.listdir(data["data_dir"])


def test_api_meta_and_stats():
    client = TestClient(app.app)
    meta = client.get("/api/meta").json()
    assert "model_version" in meta
    assert meta["n_satellites"] == 445

    stats = client.get("/api/stats").json()
    assert stats["total_satellites"] == 445
    assert stats["regimes"]["LEO"] == 256
    assert stats["regimes"]["GEO"] == 125
    assert stats["regimes"]["MEO"] == 64
    assert stats["satellites_with_events"] == 101
    assert stats["total_events"] == 340


def test_search_and_filtering():
    client = TestClient(app.app)
    # Search all
    all_sats = client.get("/api/search?limit=0").json()
    assert len(all_sats) == 445

    # Filter by regime
    leo_sats = client.get("/api/search?regime=LEO&limit=0").json()
    assert len(leo_sats) == 256
    assert all(s["regime"] == "LEO" for s in leo_sats)

    # Filter by events
    event_sats = client.get("/api/search?has_events=true&limit=0").json()
    assert len(event_sats) == 101

    # Search by query
    hits = client.get("/api/search?q=TERRA").json()
    assert len(hits) >= 1
    assert any("TERRA" in s["name"] for s in hits)


def test_events_feed_and_positive_deltav():
    client = TestClient(app.app)
    evs = client.get("/api/events?limit=50").json()
    assert len(evs) == 50
    # Every delta-v must be a non-negative scalar magnitude
    for e in evs:
        assert e["dv_ms"] >= 0.0, f"Negative dv_ms found: {e}"

    # Check a satellite with known events
    sat = client.get("/api/satellite/100330").json()
    assert sat["status"] == "ok"
    assert len(sat["events"]) >= 1
    for e in sat["events"]:
        assert e["dv_ms"] >= 0.0


def test_tle_validation():
    client = TestClient(app.app)
    # Valid ISS TLE
    l1 = "1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927"
    l2 = "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537"
    res = client.post("/api/validate_tle", json={"line1": l1, "line2": l2, "name": "ISS"}).json()
    assert res["valid"] is True
    assert res["regime"] == "LEO"
    assert 300 < res["alt_km"] < 450
    assert abs(res["inc_deg"] - 51.6416) < 1e-3

    # Invalid checksum
    bad_l1 = "1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2929"
    res_bad = client.post("/api/validate_tle", json={"line1": bad_l1, "line2": l2}).json()
    assert res_bad["valid"] is False
    assert "checksum" in res_bad["error"].lower()


def test_clean_url_spa_fallback():
    client = TestClient(app.app)
    for route in ["/catalog", "/satellite/25544", "/events", "/science", "/workspace/overview"]:
        res = client.get(route)
        assert res.status_code == 200, f"Expected 200 for {route}, got {res.status_code}"
        assert "text/html" in res.headers.get("content-type", "")

    assert client.get("/api/v1/nonexistent-endpoint").status_code == 404
    assert client.get("/static/nonexistent-asset.js").status_code == 404


if __name__ == "__main__":
    test_api_health_and_data_dir()
    test_api_meta_and_stats()
    test_search_and_filtering()
    test_events_feed_and_positive_deltav()
    test_tle_validation()
    print("ALL TESTS PASSED SUCCESSFULLY!")
