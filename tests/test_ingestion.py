"""
Tests for public and private data ingestion, multi-format parsing, CelesTrak, and Space-Track connectors.
"""
from unittest.mock import MagicMock, patch
import pytest

from centinela.ingestion.parser import (
    parse_tle_file_content,
    parse_csv_file_content,
    detect_and_parse_file,
)
from centinela.orbital.physics import parse_tle, tle_checksum
from centinela.orbital.series import process_raw_records_to_daily_series
from centinela.ingestion.celestrak import CelesTrakConnector
from centinela.ingestion.spacetrack import SpaceTrackConnector


VALID_TLE_L1 = "1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927"
VALID_TLE_L2 = "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537"


def test_tle_checksum_validation():
    assert tle_checksum(VALID_TLE_L1) is True
    assert tle_checksum(VALID_TLE_L2) is True

    # Bad checksum
    bad_l1 = VALID_TLE_L1[:-1] + "9"
    assert tle_checksum(bad_l1) is False

    # Short line
    assert tle_checksum("1 25544U short line") is False


def test_multi_record_tle_parsing():
    content = f"""ISS (ZARYA)
{VALID_TLE_L1}
{VALID_TLE_L2}
STARLINK-3120
1 50124U 21115A   24089.41289124  .00008412  00000-0  59124-3 0  9995
2 50124  53.0542 124.8912 0001421  89.4124 270.7124 15.06412489145212
"""
    records, errors = parse_tle_file_content(content)
    assert len(records) == 2
    assert len(errors) == 0
    assert records[0]["norad_id"] == "25544"
    assert records[0]["name"] == "ISS (ZARYA)"
    assert records[1]["norad_id"] == "50124"
    assert records[1]["name"] == "STARLINK-3120"


def test_csv_ephemeris_parsing():
    csv_content = """datetime,inclination,raan,eccentricity,arg_perigee,mean_anomaly,mean_motion
2026-01-01 12:00:00,51.64,247.46,0.00067,130.53,325.02,15.72
2026-01-02 12:00:00,51.64,248.50,0.00068,131.00,326.00,15.72
"""
    records, errors = parse_csv_file_content(csv_content)
    assert len(records) == 2
    assert len(errors) == 0
    assert records[0]["mean_motion"] == 15.72


def test_series_processing_with_spikes_and_duplicates():
    # Construct raw records with duplicates and a spike
    rows = []
    base_date = "2026-01-01"
    for day in range(30):
        rows.append({
            "datetime": f"2026-01-{day+1:02d} 12:00:00",
            "inclination": 51.64,
            "raan": 240.0 + day * 0.5,
            "eccentricity": 0.0005,
            "arg_perigee": 120.0,
            "mean_anomaly": 50.0,
            "mean_motion": 15.5,
        })
    # Add duplicate epoch
    rows.append(dict(rows[5]))
    # Add an isolated bad spike at index 15
    rows[15]["mean_motion"] = 14.2  # large jump

    daily_df, summary = process_raw_records_to_daily_series(rows, norad_id=99999, name="TestSat")
    assert summary["duplicates_dropped"] >= 1
    assert summary["spikes_removed"] >= 1
    assert len(daily_df) > 0


def test_celestrak_connector_with_mock():
    connector = CelesTrakConnector(base_url="https://mock.celestrak.org")

    with patch.object(connector.session, "get") as mock_get:
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.text = f"ISS (ZARYA)\n{VALID_TLE_L1}\n{VALID_TLE_L2}"
        mock_get.return_value = mock_resp

        res = connector.fetch_tle_by_norad(25544)
        assert res is not None
        assert res["valid"] is True
        assert res["norad_id"] == "25544"
        assert res["regime"] == "LEO"


def test_spacetrack_connector_unconfigured():
    connector = SpaceTrackConnector(user="", password="")
    assert connector.is_configured() is False
    with pytest.raises(RuntimeError, match="not configured"):
        connector.login()


def test_spacetrack_connector_mocked():
    connector = SpaceTrackConnector(user="testuser", password="testpassword", min_interval_seconds=0.0)
    with patch.object(connector.session, "post") as mock_post, patch.object(connector.session, "get") as mock_get:
        # Mock login response
        mock_login_resp = MagicMock()
        mock_login_resp.status_code = 200
        mock_login_resp.text = "Logged in successfully"
        mock_post.return_value = mock_login_resp

        # Mock query response
        mock_query_resp = MagicMock()
        mock_query_resp.status_code = 200
        mock_query_resp.json.return_value = [{"NORAD_CAT_ID": 25544, "EPOCH": "2026-01-01"}]
        mock_get.return_value = mock_query_resp

        history = connector.fetch_history(25544, days=10)
        assert len(history) == 1
        assert history[0]["NORAD_CAT_ID"] == 25544
