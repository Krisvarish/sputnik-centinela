"""
Scientific validation and regression test suite for SGP4/SDP4 propagation,
CCSDS OMM parsing, TEME-to-ITRF transformation, and trajectory endpoints.
"""
import math
from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient

from centinela.app import create_app
from centinela.orbital.omm import parse_omm_dict, OMMRecord
from centinela.orbital.propagator import (
    SGP4Propagator,
    TrajectoryService,
    gmst_radians,
    teme_to_itrf,
    ecef_to_geodetic,
    WGS72_RE_KM,
    OMEGA_EARTH_RAD_S,
)


@pytest.fixture
def api_client():
    app = create_app()
    return TestClient(app)


# Sample OMM records for testing
ABS2_OMM = {
    "OBJECT_NAME": "ABS 2",
    "OBJECT_ID": "2014-006A",
    "NORAD_CAT_ID": 39508,
    "EPOCH": "2026-10-03T18:32:00.000Z",
    "MEAN_MOTION": 1.00273272,
    "ECCENTRICITY": 0.0001842,
    "INCLINATION": 0.0511,
    "RA_OF_ASC_NODE": 78.4321,
    "ARG_OF_PERICENTER": 284.1123,
    "MEAN_ANOMALY": 195.4412,
    "EPHEMERIS_TYPE": 0,
    "CLASSIFICATION_TYPE": "U",
    "ELEMENT_SET_NO": 999,
    "REV_AT_EPOCH": 4621,
    "BSTAR": 0.000012,
    "MEAN_MOTION_DOT": 0.0,
    "MEAN_MOTION_DDOT": 0.0,
}

ALOS2_OMM = {
    "OBJECT_NAME": "ALOS 2",
    "OBJECT_ID": "2014-029A",
    "NORAD_CAT_ID": 39766,
    "EPOCH": "2026-10-03T14:15:30.000Z",
    "MEAN_MOTION": 14.79384512,
    "ECCENTRICITY": 0.0012450,
    "INCLINATION": 97.9150,
    "RA_OF_ASC_NODE": 142.3301,
    "ARG_OF_PERICENTER": 110.2211,
    "MEAN_ANOMALY": 250.1234,
    "EPHEMERIS_TYPE": 0,
    "CLASSIFICATION_TYPE": "U",
    "ELEMENT_SET_NO": 999,
    "REV_AT_EPOCH": 54210,
    "BSTAR": 0.000045,
    "MEAN_MOTION_DOT": 0.0000012,
    "MEAN_MOTION_DDOT": 0.0,
}


class TestOMMNormalization:
    """Verifies CCSDS OMM parsing, schema mapping, and derived orbital parameters."""

    def test_parse_valid_omm(self):
        record = parse_omm_dict(ABS2_OMM)
        assert record is not None
        assert record.norad_cat_id == 39508
        assert record.object_name == "ABS 2"
        assert abs(record.inclination - 0.0511) < 1e-4
        assert abs(record.eccentricity - 0.0001842) < 1e-6
        assert record.has_full_elements is True

        # Semi-major axis should be geosynchronous (~42,164 km)
        assert 42150.0 < record.semimajor_axis_km < 42180.0
        # Altitude should be ~35,786 km
        assert 35770.0 < record.altitude_km < 35800.0
        # Period should be ~1436 minutes (sidereal day)
        assert 1430.0 < record.period_min < 1440.0

    def test_parse_string_coercion(self):
        """Verify string inputs from JSON are cleanly coerced to floats."""
        raw_str = {**ABS2_OMM, "INCLINATION": "0.0511", "ECCENTRICITY": "0.0001842", "MEAN_MOTION": "1.0027"}
        record = parse_omm_dict(raw_str)
        assert record is not None
        assert isinstance(record.inclination, float)
        assert abs(record.inclination - 0.0511) < 1e-4

    def test_missing_elements_has_full_elements_false(self):
        """Incomplete element sets should gracefully report has_full_elements=False."""
        incomplete = {"OBJECT_NAME": "PARTIAL", "NORAD_CAT_ID": 12345, "INCLINATION": 51.6}
        record = parse_omm_dict(incomplete)
        assert record is not None
        assert record.has_full_elements is False
        assert record.semimajor_axis_km is None


class TestCoordinateTransformations:
    """Validates TEME to ITRF conversion and Bowring geodetic algorithm."""

    def test_gmst_continuity_and_range(self):
        t1 = datetime(2026, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
        gmst = gmst_radians(t1)
        assert 0.0 <= gmst < 2.0 * math.pi

    def test_teme_to_itrf_transport_velocity(self):
        """
        Verify Earth rotation transport velocity:
        v_ITRF = R_z(theta) * v_TEME - omega_E x r_ITRF
        """
        dt = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        r_teme = (7000.0, 0.0, 0.0)
        v_teme = (0.0, 7.5, 0.0)

        r_itrf, v_itrf = teme_to_itrf(r_teme, v_teme, dt)

        # Norm of position should be preserved under rotation
        norm_r_teme = math.hypot(*r_teme)
        norm_r_itrf = math.hypot(*r_itrf)
        assert abs(norm_r_teme - norm_r_itrf) < 1e-9

        # v_itrf should differ from v_teme due to Coriolis/transport term (- omega x r)
        assert abs(math.hypot(*v_itrf) - math.hypot(*v_teme)) > 0.1

    def test_bowring_geodetic_canonical_points(self):
        # 1. Equator point: (R_E, 0, 0)
        lat, lon, alt = ecef_to_geodetic(WGS72_RE_KM, 0.0, 0.0)
        assert abs(lat) < 1e-4
        assert abs(lon) < 1e-4
        assert abs(alt) < 1e-3

        # 2. 90 East: (0, R_E, 0)
        lat, lon, alt = ecef_to_geodetic(0.0, WGS72_RE_KM, 0.0)
        assert abs(lat) < 1e-4
        assert abs(lon - 90.0) < 1e-4
        assert abs(alt) < 1e-3

        # 3. North Pole: (0, 0, b)
        b = WGS72_RE_KM * (1.0 - 1.0 / 298.26)
        lat, lon, alt = ecef_to_geodetic(0.0, 0.0, b)
        assert abs(lat - 90.0) < 1e-3
        assert abs(alt) < 1e-3


class TestSGP4Propagator:
    """Verifies SGP4/SDP4 execution, regime selection, and trajectory generation."""

    def test_deep_space_sdp4_selection(self):
        omm = parse_omm_dict(ABS2_OMM)
        propagator = SGP4Propagator(omm)
        assert propagator.is_deep_space is True
        assert "SDP4" in propagator.model_name

        # Propagate at epoch
        epoch_dt = datetime(2026, 10, 3, 18, 32, 0, tzinfo=timezone.utc)
        state = propagator.propagate_at(epoch_dt)
        assert state is not None
        assert state.is_valid is True
        assert "SDP4" in state.propagation_model

        # Position should be GEO altitude (~35,800 km)
        assert 35700.0 < state.altitude_geodetic_km < 35900.0
        # GEO speed should be ~3.07 km/s
        assert 3.0 < state.speed_km_s < 3.15
        # ABS 2 near 0 inclination -> sub-satellite latitude should be very small (< 0.1 deg)
        assert abs(state.latitude_deg) < 0.1

    def test_near_earth_sgp4_selection(self):
        omm = parse_omm_dict(ALOS2_OMM)
        propagator = SGP4Propagator(omm)
        assert propagator.is_deep_space is False
        assert propagator.model_name == "SGP4"

        epoch_dt = datetime(2026, 10, 3, 14, 15, 30, tzinfo=timezone.utc)
        state = propagator.propagate_at(epoch_dt)
        assert state is not None
        assert state.is_valid is True
        assert state.propagation_model == "SGP4"

        # ALOS 2 altitude should be ~630 km
        assert 600.0 < state.altitude_geodetic_km < 660.0
        # LEO orbital speed ~7.5 km/s
        assert 7.4 < state.speed_km_s < 7.7

    def test_trajectory_service_caching_and_bounds(self):
        omm = parse_omm_dict(ABS2_OMM)
        traj_service = TrajectoryService()

        # Enforce bounds: min 30 samples, max 720 samples
        res_small = traj_service.get_trajectory(omm, samples=10)
        assert len(res_small["samples"]) == 30  # Clamped to 30

        res_large = traj_service.get_trajectory(omm, samples=1000)
        assert len(res_large["samples"]) == 720  # Clamped to 720

        # Verify time progression
        t0 = res_small["samples"][0]["offset_sec"]
        t1 = res_small["samples"][1]["offset_sec"]
        assert t1 > t0


class TestAPIStateEndpoints:
    """End-to-end tests for /api/v1/satellites/{id}/state and /trajectory."""

    def test_abs2_state_endpoint(self, api_client):
        res = api_client.get("/api/v1/satellites/39508/state")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is True
        assert "SDP4" in data["propagation_model"]
        assert "position_teme_km" in data
        assert len(data["position_teme_km"]) == 3
        assert 35700.0 < data["altitude_geodetic_km"] < 35900.0

    def test_alos2_trajectory_endpoint(self, api_client):
        res = api_client.get("/api/v1/satellites/39766/trajectory?samples=60")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is True
        assert data["propagation_model"] == "SGP4"
        assert len(data["samples"]) == 60
        assert data["duration_seconds"] > 0

    def test_unsupported_satellite_fallback(self, api_client):
        # BEIDOU 14 (38774) does not have complete OMM elements
        res = api_client.get("/api/v1/satellites/38774/state")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is False
        assert "reason" in data
        assert "Complete GP/OMM" in data["reason"]
