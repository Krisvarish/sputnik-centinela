"""Run:  python test_data_layer.py     (or: pytest test_data_layer.py)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import numpy as np
import pandas as pd

import orbit_physics as op
import build_series as bs


def test_known_orbits():
    a_iss = float(op.mean_sma_km(15.5, 0.0005, 51.64))
    assert 6780 < a_iss < 6815, a_iss                       # ~420 km altitude
    a_geo = float(op.mean_sma_km(op.SIDEREAL_REV_PER_DAY, 0.0002, 0.05))
    assert abs(a_geo - 42164) < 5, a_geo
    a_gps = float(op.mean_sma_km(2.00561, 0.005, 55.0))
    assert abs(a_gps - 26560) < 40, a_gps


def test_matches_sgp4_library_if_available():
    try:
        from sgp4.api import Satrec, WGS72
    except ImportError:
        print("  (sgp4 not installed - skipped cross-check)")
        return
    from sgp4.api import Satrec
    for n, e, i in [(15.5, 0.0005, 51.64), (14.2, 0.0001, 98.7), (1.0027, 0.0002, 0.05),
                    (2.0056, 0.004, 55.0), (13.4, 0.02, 82.0)]:
        sat = Satrec()
        sat.sgp4init(WGS72, 'i', 1, 25000.0, 1e-5, 0.0, 0.0, e, 1.0, np.radians(i),
                     0.0, n * 2 * np.pi / 1440.0, 0.0)
        ours = float(op.mean_sma_km(n, e, i))
        theirs = sat.a * op.RE
        assert abs(ours - theirs) < 0.05, (n, ours, theirs)


def test_regimes():
    R = lambda n, e, i: op.classify_regime(float(op.mean_sma_km(n, e, i)), e, i)
    assert R(15.5, 0.0005, 51.64)["regime"] == "LEO"
    assert R(14.2, 0.0001, 98.7)["regime"] == "LEO"
    assert R(2.0056, 0.005, 55.0)["regime"] == "MEO"
    g = R(1.002712, 0.0002, 0.04)
    assert g["regime"] == "GEO" and g["station_kept"]
    i901 = R(0.9882, 0.00024, 1.53)
    assert i901["regime"] == "GEO" and not i901["station_kept"]   # drifting GEO
    assert R(2.0, 0.74, 63.4)["regime"] == "OTHER"                # Molniya
    assert R(1.0027, 0.0002, 25.0)["regime"] == "OTHER"          # too inclined for GEO


def test_burn_physics_roundtrip():
    a = 6800.0
    da = float(op.da_from_dv_km(a, 1.0))
    assert 1.5 < da < 2.1, da                                  # ~1.8 km per m/s at LEO
    assert abs(float(op.dv_from_da_ms(a, da)) - 1.0) < 1e-9


def _synthetic(n_days=200, decay_km_day=-0.05, burn_day=None, burn_km=0.0, seed=0):
    rng = np.random.default_rng(seed)
    t0 = pd.Timestamp("2025-01-01")
    rows = []
    a = 6900.0
    for d in range(n_days):
        a += decay_km_day
        if burn_day is not None and d == burn_day:
            a += burn_km
        for k in range(rng.integers(1, 4)):                      # 1-3 TLEs/day
            ep = t0 + pd.Timedelta(days=d, hours=float(rng.uniform(0, 24)))
            aa = a + rng.normal(0, 0.05)
            n = np.sqrt(op.MU / aa ** 3) * 86400 / (2 * np.pi)
            rows.append(dict(norad_id=999, name="SYN", datetime=ep, inclination=97.5,
                             raan=10.0, eccentricity=0.001, arg_perigee=90.0,
                             mean_anomaly=0.0, mean_motion=n, ndot=0.0, bstar=1e-4))
    return pd.DataFrame(rows)


def test_spike_removed_but_maneuver_kept():
    df = _synthetic(burn_day=100, burn_km=+4.0)
    df = df.sort_values("datetime").reset_index(drop=True)
    # inject one bad TLE (a jump of ~ +30 km) at an interior index
    j = 150
    df.loc[j, "mean_motion"] *= 0.99
    clean, n_spk = bs.clean_one(df)
    assert n_spk >= 1
    daily = bs.daily_resample(bs.to_state(clean))
    a = daily["a_km"].values
    # the spike is gone
    assert np.abs(np.diff(a)).max() < 6.0, np.abs(np.diff(a)).max()
    # the +4 km burn is still visible as a persistent step
    jump = np.diff(a)[95:105].max()
    assert jump > 2.5, jump
    assert (daily["gap_days"] <= 1).all()                        # no fabricated rows


def test_daily_one_per_day_no_ffill():
    df = _synthetic(n_days=60)
    df = df[~df["datetime"].dt.day.isin([10, 11, 12])]           # create a 4-day gap
    clean, _ = bs.clean_one(df)
    d = bs.daily_resample(bs.to_state(clean))
    assert d["date"].is_unique
    assert d["gap_days"].max() >= 4


def test_event_detector_rejects_single_epoch_spike():
    from event_detector import detect_events
    dates = pd.date_range("2026-06-01", periods=45, freq="D")
    a_series = np.full(45, 6900.0)
    a_series[20] += 3.0   # single-epoch spike must be rejected
    a_series[30:] += 2.0  # persistent 2 km raise must be detected
    df = pd.DataFrame({"date": dates, "a_km": a_series, "inc_deg": np.full(45, 97.5)})
    evs = detect_events(df, regime="LEO")
    assert len(evs) == 1
    assert evs[0]["kind"] == "orbit raise"
    assert evs[0]["confirmed"] is True
    assert evs[0]["dv_ms"] > 0.0


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("PASS", name)
    print("\nAll data-layer tests passed.")
