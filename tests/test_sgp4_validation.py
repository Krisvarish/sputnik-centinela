"""
Scientific validation and regression test suite for SGP4/SDP4 propagation,
CCSDS OMM parsing, TEME-to-PEF/ITRF coordinate transformations, trajectory endpoints,
and independent astrodynamic reference verification.
"""
from datetime import datetime, timezone, timedelta
import json
import math
import pytest
from fastapi.testclient import TestClient
from sgp4.api import Satrec, WGS72

from centinela.app import create_app
from centinela.orbital.omm import parse_omm_dict, OMMRecord, synthesize_omm_from_elements
from centinela.orbital.propagator import (
    SGP4Propagator,
    TrajectoryService,
    gmst_radians,
    teme_to_itrf,
    ecef_to_geodetic,
    WGS72_RE_KM,
    WGS72_FLATTENING,
    OMEGA_EARTH_RAD_S,
)


@pytest.fixture
def api_client():
    app = create_app()
    return TestClient(app)


# Sample historical OMM records for testing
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
    """Verifies CCSDS OMM parsing, schema mapping, versioning, and derived orbital parameters."""

    def test_parse_valid_omm(self):
        record = parse_omm_dict(ABS2_OMM)
        assert record is not None
        assert record.norad_cat_id == 39508
        assert record.object_name == "ABS 2"
        assert abs(record.inclination - 0.0511) < 1e-4
        assert abs(record.eccentricity - 0.0001842) < 1e-6
        assert record.has_full_elements is True
        assert record.ccsds_omm_vers in ("2.0", "3.0")

        # Semi-major axis should be geosynchronous (~42,164 km)
        assert 42150.0 < record.semimajor_axis_km < 42180.0
        # Altitude should be ~35,786 km
        assert 35770.0 < record.altitude_km < 35800.0
        # Period should be ~1436 minutes (sidereal day)
        assert 1430.0 < record.period_min < 1440.0

        # Element set fingerprint should be a 16-hex deterministic string
        fp = record.element_fingerprint()
        assert len(fp) == 16
        assert fp == record.element_fingerprint()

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

    def test_six_digit_norad_id_support(self):
        """Verify 6-digit NORAD IDs remain intact throughout parsing and SGP4 initialization."""
        six_digit = {**ABS2_OMM, "NORAD_CAT_ID": 123456, "OBJECT_NAME": "SIX-DIGIT"}
        rec = parse_omm_dict(six_digit)
        assert rec.norad_cat_id == 123456
        fields = rec.to_sgp4_fields()
        assert fields["NORAD_CAT_ID"] == 123456
        sat = Satrec()
        from sgp4 import omm as sgp4_omm
        sgp4_omm.initialize(sat, fields, WGS72)
        assert sat.satnum == 123456


class TestFreshnessRegression:
    """
    Audit Item 1: Element freshness classification.
    Verifies that element sets older than 7 days are strictly STALE,
    never RECENT, and tests future-dated, missing, and timezone-naive cases.
    """

    def test_abs2_exact_report_timestamps_stale(self):
        """
        Exact report case:
        - epoch: 2026-10-03T18:32:00.000Z
        - requested: 2026-11-05T18:39:09.923786+00:00
        - age: ~33.0 days
        Must report STALE, NOT RECENT.
        """
        omm = parse_omm_dict(ABS2_OMM)
        prop = SGP4Propagator(omm)
        t_req = datetime.fromisoformat("2026-11-05T18:39:09.923786+00:00")
        state = prop.propagate(t_req)

        assert state.element_age_days is not None
        assert abs(state.element_age_days - 33.0) < 0.1
        # Critical assertion: must be STALE
        assert state.freshness_status == "STALE"
        assert state.freshness_status != "RECENT"

    def test_recent_element_set_within_seven_days(self):
        """Element set <= 7 days old is classified RECENT."""
        omm = parse_omm_dict(ABS2_OMM)
        prop = SGP4Propagator(omm)
        epoch_dt = datetime.fromisoformat("2026-10-03T18:32:00+00:00")
        t_req = epoch_dt + timedelta(days=3.5)
        state = prop.propagate(t_req)
        assert state.freshness_status == "RECENT"
        assert abs(state.element_age_days - 3.5) < 0.01

    def test_future_dated_element_epoch(self):
        """Element epoch in the future relative to requested time is classified FUTURE."""
        omm = parse_omm_dict(ABS2_OMM)
        prop = SGP4Propagator(omm)
        epoch_dt = datetime.fromisoformat("2026-10-03T18:32:00+00:00")
        t_req = epoch_dt - timedelta(days=2.0)
        state = prop.propagate(t_req)
        assert state.freshness_status == "FUTURE"
        assert state.element_age_days < 0

    def test_missing_and_malformed_epoch(self):
        """Missing or corrupt epoch string yields UNKNOWN status without crashing."""
        omm_no_epoch = parse_omm_dict({**ABS2_OMM, "EPOCH": ""})
        prop = SGP4Propagator(omm_no_epoch)
        st1 = prop.propagate(datetime.now(timezone.utc))
        assert st1.freshness_status == "UNKNOWN"
        assert st1.element_age_days is None

        omm_bad_epoch = parse_omm_dict({**ABS2_OMM, "EPOCH": "NOT-A-DATE"})
        prop_bad = SGP4Propagator(omm_bad_epoch)
        st2 = prop_bad.propagate(datetime.now(timezone.utc))
        assert st2.freshness_status == "UNKNOWN"
        assert st2.element_age_days is None

    def test_timezone_naive_epoch_handled(self):
        """Timezone-naive epoch is normalized to UTC without raising exception."""
        omm_naive = parse_omm_dict({**ABS2_OMM, "EPOCH": "2026-10-03T18:32:00"})
        prop = SGP4Propagator(omm_naive)
        st = prop.propagate(datetime(2026, 10, 5, 18, 32, 0))
        assert st.freshness_status == "RECENT"
        assert abs(st.element_age_days - 2.0) < 0.01

    def test_distinct_timestamps_preserved(self):
        """Verify element epoch, requested time, and computation time remain distinct."""
        omm = parse_omm_dict(ABS2_OMM)
        prop = SGP4Propagator(omm)
        t_req = datetime(2026, 11, 5, 18, 0, 0, tzinfo=timezone.utc)
        state = prop.propagate(t_req)
        assert state.element_epoch_utc == ABS2_OMM["EPOCH"]
        assert state.requested_time_utc == t_req.isoformat()
        assert state.computed_at_utc != state.element_epoch_utc
        assert state.computed_at_utc != state.requested_time_utc


class TestCartesianGeodeticConsistency:
    """
    Audit Item 2: ITRF Cartesian vector versus latitude and longitude consistency.
    Proves that the report's example vector does not match its claimed lat/lon,
    and proves internal mathematical consistency for every valid output.
    """

    def test_report_example_vector_inconsistency(self):
        """
        Verify the report's exact vector [42179.8, -312.4, 38.12] km.
        Independent derivation:
        - normalized lon = atan2(-312.4, 42179.8) = -0.4243 deg (or 359.576 deg)
        - geocentric lat = atan2(38.12, hypot(42179.8, -312.4)) = +0.0518 deg
        - WGS-72 geodetic lat = +0.0518 deg
        Must NOT equal the report's latitude = -0.0312 deg or longitude = 75.1245 deg.
        """
        x_e, y_e, z_e = 42179.8, -312.4, 38.12
        lat, lon, alt = ecef_to_geodetic(x_e, y_e, z_e)

        derived_lon = math.degrees(math.atan2(y_e, x_e))
        derived_geocentric_lat = math.degrees(math.atan2(z_e, math.hypot(x_e, y_e)))

        assert abs(derived_lon - (-0.4243)) < 0.001
        assert abs(lat - 0.0518) < 0.001
        assert abs(derived_geocentric_lat - 0.0518) < 0.001

        # Direct contradiction test against the report text:
        assert lat != -0.0312
        assert lon != 75.1245
        assert abs(lat - (-0.0312)) > 0.08  # Mismatched by > 0.08 degrees
        assert abs(lon - 75.1245) > 75.0  # Mismatched by > 75 degrees

    def test_propagated_state_vector_and_geodetic_invariant(self):
        """
        In every state returned by SGP4Propagator:
        - longitude must equal normalized atan2(y, x) within numerical precision (< 0.001 deg)
        - latitude and altitude must strictly match ecef_to_geodetic
        """
        omm = parse_omm_dict(ABS2_OMM)
        prop = SGP4Propagator(omm)
        t_req = datetime(2026, 11, 5, 18, 39, 9, 923786, tzinfo=timezone.utc)
        st = prop.propagate(t_req)

        assert st.position_itrf_km is not None
        x, y, z = st.position_itrf_km

        recomputed_lon = (math.degrees(math.atan2(y, x)) + 180.0) % 360.0 - 180.0
        recomputed_lat, _, recomputed_alt = ecef_to_geodetic(x, y, z)

        assert abs(st.longitude_deg - recomputed_lon) < 0.001
        assert abs(st.latitude_deg - recomputed_lat) < 0.001
        assert abs(st.altitude_geodetic_km - recomputed_alt) < 0.01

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
        b = WGS72_RE_KM * (1.0 - WGS72_FLATTENING)
        lat, lon, alt = ecef_to_geodetic(0.0, 0.0, b)
        assert abs(lat - 90.0) < 1e-3
        assert abs(alt) < 1e-3


class TestLatitudeRangeAndRetrogradeOrbit:
    """
    Audit Item 3: Sub-satellite latitude semantics and retrograde orbit limits.
    Proves that latitude never exceeds +-90 deg and retrograde inclination (e.g. 97.92 deg)
    yields a maximum sub-satellite latitude of ~82.1 deg, NEVER 97.9 deg.
    """

    def test_alos2_retrograde_latitude_bounds(self):
        """
        ALOS 2 has inclination 97.915 deg (retrograde near-polar LEO).
        Theoretical maximum absolute latitude = 180 - 97.915 + oblateness ~ 82.13 deg.
        Verify ground-track latitude across an entire orbit is strictly in [-90, +90]
        and peak latitude is ~82.1 deg, proving 97.9 deg is inclination, not latitude.
        """
        omm = parse_omm_dict(ALOS2_OMM)
        prop = SGP4Propagator(omm)
        epoch_dt = datetime(2026, 10, 3, 14, 15, 30, tzinfo=timezone.utc)
        traj = prop.generate_trajectory(epoch_dt, duration_seconds=6000, samples=240)

        lats = [s["lat"] for s in traj if s["lat"] is not None]
        assert len(lats) == 240

        # Invariant 1: No latitude outside [-90, +90]
        for lat in lats:
            assert -90.0 <= lat <= 90.0

        # Invariant 2: Peak latitude must be ~82.1 deg (within 81.0 .. 83.0)
        max_lat = max(lats)
        min_lat = min(lats)
        assert 81.5 < max_lat < 82.5
        assert -82.5 < min_lat < -81.5

        # Critical assertion: Peak latitude MUST NOT equal 97.9 deg
        assert max_lat < 85.0
        assert not any(abs(l) > 90.0 for l in lats)

    def test_retrograde_inclination_vs_latitude_semantic_separation(self):
        """Verify inclination field preserves 97.915 deg while latitude remains <= 82.13 deg."""
        omm = parse_omm_dict(ALOS2_OMM)
        assert omm.inclination == 97.9150

        prop = SGP4Propagator(omm)
        st = prop.propagate(datetime(2026, 10, 3, 14, 15, 30, tzinfo=timezone.utc))
        assert abs(st.latitude_deg) <= 90.0
        assert abs(st.latitude_deg) < omm.inclination


class TestCoordinateTransformationsAndPEFDisclosure:
    """
    Audit Item 4: Coordinate transformation verification and Option B PEF disclosure.
    Verifies IAU-82 GMST rotation, Earth rotation transport velocity,
    and frame identification.
    """

    def test_gmst_continuity_and_range(self):
        t1 = datetime(2026, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
        gmst = gmst_radians(t1)
        assert 0.0 <= gmst < 2.0 * math.pi

    def test_teme_to_itrf_transport_velocity(self):
        """
        Verify Earth rotation transport velocity:
        v_ECEF = R_z(theta) * v_TEME - (omega_E x r_ECEF)
        """
        dt = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
        r_teme = (7000.0, 0.0, 0.0)
        v_teme = (0.0, 7.5, 0.0)

        r_itrf, v_itrf = teme_to_itrf(r_teme, v_teme, dt)

        # Norm of position vector must be preserved under pure rotation
        norm_r_teme = math.hypot(*r_teme)
        norm_r_itrf = math.hypot(*r_itrf)
        assert abs(norm_r_teme - norm_r_itrf) < 1e-9

        # Transport term: v_itrf differs from v_teme due to Earth rotation
        assert abs(math.hypot(*v_itrf) - math.hypot(*v_teme)) > 0.1

    def test_frame_label_discloses_pef_approximation(self):
        """Verify the state response truthfully reports PEF frame label."""
        omm = parse_omm_dict(ABS2_OMM)
        prop = SGP4Propagator(omm)
        st = prop.propagate(datetime(2026, 10, 3, 18, 32, 0, tzinfo=timezone.utc))
        assert "PEF" in st.earth_fixed_frame
        assert "WGS-72" in st.gravity_model
        assert "TEME" in st.frame


class TestValladoReferenceVectors:
    """
    Audit Item 5: SGP4 reference validation using published Vallado AIAA-2006-6753
    benchmark test vectors from official verification sets (SGP4-VER.TLE / tcppver.out).
    """

    def test_vallado_satellite_00005_vanguard2(self):
        """
        Vallado test case for NORAD 00005 (Vanguard 2):
        Epoch 00179.78495062 (2000-06-27 18:50:19.73).
        Published tcppver.out benchmark:
        - t = 0 min:
          r = [7022.46529266, -1400.08296755, 0.03995155] km
          v = [1.893841015, 6.405893759, 4.534807250] km/s
        - t = 360 min:
          r = [-7154.03120202, -3783.17682504, -3536.19412294] km
          v = [4.741887409, -4.151817765, -2.093935425] km/s
        """
        line1 = "1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753"
        line2 = "2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667"
        sat = Satrec.twoline2rv(line1, line2, WGS72)

        # At t = 0
        err0, r0, v0 = sat.sgp4_tsince(0.0)
        assert err0 == 0
        assert abs(r0[0] - 7022.46529266) < 1e-4
        assert abs(r0[1] - (-1400.08296755)) < 1e-4
        assert abs(r0[2] - 0.03995155) < 1e-4
        assert abs(v0[0] - 1.893841015) < 1e-5

        # At t = 360
        err360, r360, v360 = sat.sgp4_tsince(360.0)
        assert err360 == 0
        assert abs(r360[0] - (-7154.03120202)) < 1e-4
        assert abs(r360[1] - (-3783.17682504)) < 1e-4
        assert abs(r360[2] - (-3536.19412294)) < 1e-4
        assert abs(v360[0] - 4.741887409) < 1e-5

    def test_vallado_satellite_06251_delta1_leo(self):
        """
        Vallado near-Earth LEO test case for NORAD 06251 (DELTA 1 DEB):
        Published tcppver.out benchmark at t = 120 min:
        r = [-3935.69800083, 409.10980837, 5471.33577327] km
        v = [-3.374784183, -6.635211043, -1.942056221] km/s
        """
        line1 = "1 06251U 62025E   06176.82412014  .00008885  00000-0  12808-3 0  3985"
        line2 = "2 06251  58.0579  54.0425 0030035 139.1568 221.1854 15.56387291  6774"
        sat = Satrec.twoline2rv(line1, line2, WGS72)
        err, r120, v120 = sat.sgp4_tsince(120.0)
        assert err == 0
        assert abs(r120[0] - (-3935.69800083)) < 1e-4
        assert abs(r120[1] - 409.10980837) < 1e-4
        assert abs(r120[2] - 5471.33577327) < 1e-4

    def test_vallado_satellite_04632_deep_space_sdp4(self):
        """
        Vallado deep-space SDP4 case for NORAD 04632 (Satrec method 'd'):
        Published tcppver.out benchmark at t = -4896 min:
        r = [-15129.94694545, -36907.74526221, -3487.56256701] km
        """
        line1 = "1 04632U 70093B   04031.91070959 -.00000084  00000-0  10000-3 0  9955"
        line2 = "2 04632  11.4628 273.1101 1450506 207.6000 143.9350  1.20231981 44145"
        sat = Satrec.twoline2rv(line1, line2, WGS72)
        assert sat.method == "d"  # Initialized as Deep-Space
        err, r_back, _ = sat.sgp4_tsince(-4896.0)
        assert err == 0
        assert abs(r_back[0] - (-15129.94694545)) < 1e-3
        assert abs(r_back[1] - (-36907.74526221)) < 1e-3
        assert abs(r_back[2] - (-3487.56256701)) < 1e-3


class TestTrajectoryCacheAndFingerprint:
    """
    Audit Item 7: Trajectory caching, start-time precision, and element-set fingerprinting.
    """

    def test_exact_start_time_unquantized(self):
        """When an explicit start_utc is requested, samples must start at that exact time."""
        omm = parse_omm_dict(ABS2_OMM)
        service = TrajectoryService()
        service.clear_cache()

        exact_start = datetime(2026, 11, 5, 18, 39, 14, 123456, tzinfo=timezone.utc)
        res = service.get_trajectory(omm, start_utc=exact_start, samples=60)
        assert res["start_time_utc"] == exact_start.isoformat()
        assert res["samples"][0]["time"] == exact_start.isoformat()

    def test_live_start_time_canonical_bucket(self):
        """When start_utc is omitted, start time is canonicalized to 30s bucket boundary."""
        omm = parse_omm_dict(ABS2_OMM)
        service = TrajectoryService()
        service.clear_cache()

        res = service.get_trajectory(omm, start_utc=None, samples=60)
        t0 = datetime.fromisoformat(res["start_time_utc"])
        assert t0.second % 30 == 0
        assert res["samples"][0]["time"] == res["start_time_utc"]

    def test_element_fingerprint_cache_invalidation(self):
        """Altering orbital parameters produces a new fingerprint and avoids cache collision."""
        service = TrajectoryService()
        service.clear_cache()

        rec1 = parse_omm_dict(ABS2_OMM)
        rec2 = parse_omm_dict({**ABS2_OMM, "BSTAR": 0.0005})  # Different BSTAR, same epoch

        assert rec1.element_fingerprint() != rec2.element_fingerprint()

        t_fixed = datetime(2026, 11, 5, 12, 0, 0, tzinfo=timezone.utc)
        res1 = service.get_trajectory(rec1, start_utc=t_fixed, samples=60)
        res2 = service.get_trajectory(rec2, start_utc=t_fixed, samples=60)

        assert res1["element_set_fingerprint"] != res2["element_set_fingerprint"]
        assert len(service._trajectory_cache) == 2


class TestValidationSatellitesActualRecords:
    """
    Audit Item 10: Validation of actual repository catalog satellites:
    1. ABS 2 (39508): GEO, near-equatorial, deep space SDP4.
    2. ALOS 2 (39766): retrograde near-polar LEO SSO, SGP4.
    3. AEHF 6 (45465): GEO, deep space SDP4.
    4. BEIDOU 14 (38774): incomplete elements truthful fallback.
    """

    def test_actual_abs2_record_39508(self):
        with open("deploy/data/sat/39508.json") as f:
            data = json.load(f)
        omm = parse_omm_dict(data["omm"])
        prop = SGP4Propagator(omm)
        assert prop.is_deep_space is True
        assert "SDP4" in prop.model_name
        assert prop.sat.method == "d"

        t_eval = datetime(2026, 11, 5, 18, 39, 9, 923786, tzinfo=timezone.utc)
        st = prop.propagate(t_eval)
        assert st.is_valid is True
        assert st.error_code == 0
        assert 35700.0 < st.altitude_geodetic_km < 35900.0
        assert 3.0 < st.speed_km_s < 3.15
        assert abs(st.latitude_deg) < 0.1  # Near-equatorial

    def test_actual_alos2_record_39766(self):
        with open("deploy/data/sat/39766.json") as f:
            data = json.load(f)
        omm = parse_omm_dict(data["omm"])
        prop = SGP4Propagator(omm)
        assert prop.is_deep_space is False
        assert prop.model_name == "SGP4"
        assert prop.sat.method == "n"

        t_eval = datetime(2026, 11, 5, 18, 39, 9, 923786, tzinfo=timezone.utc)
        st = prop.propagate(t_eval)
        assert st.is_valid is True
        assert 600.0 < st.altitude_geodetic_km < 680.0
        assert 7.4 < st.speed_km_s < 7.7
        assert abs(st.latitude_deg) <= 90.0
        assert abs(st.latitude_deg) < omm.inclination

    def test_actual_aehf6_record_45465(self):
        with open("deploy/data/sat/45465.json") as f:
            data = json.load(f)
        omm = parse_omm_dict(data["omm"])
        prop = SGP4Propagator(omm)
        assert prop.is_deep_space is True
        assert prop.sat.method == "d"

        t_eval = datetime(2026, 11, 5, 18, 39, 9, 923786, tzinfo=timezone.utc)
        st = prop.propagate(t_eval)
        assert st.is_valid is True
        assert 35700.0 < st.altitude_geodetic_km < 36000.0
        assert 3.0 < st.speed_km_s < 3.15

    def test_actual_beidou14_record_38774_fallback(self):
        with open("deploy/data/sat/38774.json") as f:
            data = json.load(f)
        assert "omm" not in data or data["omm"] is None


class TestAPIEndpointsIntegration:
    """End-to-end tests for /api/v1/satellites/{id}/state and /trajectory."""

    def test_abs2_state_api(self, api_client):
        res = api_client.get("/api/v1/satellites/39508/state")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is True
        assert "SDP4" in data["propagation_model"]
        assert "position_teme_km" in data
        assert len(data["position_teme_km"]) == 3
        assert "earth_fixed_frame" in data
        assert "element_set_fingerprint" in data

    def test_alos2_trajectory_api(self, api_client):
        res = api_client.get("/api/v1/satellites/39766/trajectory?samples=60")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is True
        assert data["propagation_model"] == "SGP4"
        assert len(data["samples"]) == 60
        assert "element_set_fingerprint" in data
        assert "freshness_status" in data

    def test_unsupported_satellite_fallback_api(self, api_client):
        res = api_client.get("/api/v1/satellites/38774/state")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is False
        assert "Complete GP/OMM" in data["reason"]

    def test_synthesized_satellite_trajectory_api(self, api_client):
        """Satellites with historical Keplerian parameters propagate full trajectory arc."""
        res = api_client.get("/api/v1/satellites/100270/trajectory?samples=60")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is True
        assert len(data["samples"]) == 60
        assert data["samples"][0]["valid"] is True
        assert "SDP4" in data["propagation_model"]

    def test_unsupported_satellite_trajectory_returns_empty_samples(self, api_client):
        """Unsupported data-void satellites return empty samples to trigger datamosh UI fallback."""
        res = api_client.get("/api/v1/satellites/38774/trajectory")
        assert res.status_code == 200
        data = res.json()
        assert data["propagation_available"] is False
        assert len(data["samples"]) == 0

    def test_synthesize_omm_from_elements_unit(self):
        # Valid LEO
        leo = synthesize_omm_from_elements(
            norad_cat_id=55056,
            name="VIGORIDE 5",
            a_km=6723.25,
            inc_deg=97.31,
            ecc=0.0008,
            epoch="2026-10-03",
        )
        assert leo is not None
        assert leo.has_full_elements is True
        assert leo.norad_cat_id == 55056
        assert 15.0 < leo.mean_motion < 16.0
        assert leo.regime == "LEO"

        # Invalid / Unphysical
        assert synthesize_omm_from_elements(1, "SUB-SURFACE", 6000.0, 50.0) is None
        assert synthesize_omm_from_elements(2, "NO-INC", 7000.0, None) is None
        assert synthesize_omm_from_elements(3, "NO-A", None, 50.0) is None
        assert synthesize_omm_from_elements(4, "BAD-INC", 7000.0, 195.0) is None
