"""
orbit_physics.py - physical conversions + regime classification for Sputnik Centinela v3.

Everything downstream works in PHYSICAL units (km, degrees), never in pooled
standard-scaled units.  Constants are WGS-72 because that is what TLEs / SGP4
use; using the same constants makes our Kozai->Brouwer conversion match SGP4.
"""
import numpy as np

# --- WGS-72 (SGP4) constants -------------------------------------------------
MU = 398600.8            # km^3 / s^2
RE = 6378.135            # km
J2 = 0.001082616
XKE = 60.0 / np.sqrt(RE ** 3 / MU)       # er^1.5 / min
GEO_A = 42164.17         # km, sidereal-period circular orbit
SIDEREAL_REV_PER_DAY = 1.00273790935

TWO_PI = 2.0 * np.pi


def rev_day_to_rad_min(n_rev_day):
    return np.asarray(n_rev_day, dtype=float) * TWO_PI / 1440.0


def mean_sma_km(n_rev_day, ecc, inc_deg):
    """
    Mean (Brouwer) semi-major axis from a TLE's Kozai mean motion.

    This reproduces the un-Kozai step of SGP4's `initl`:
        a1  = (xke / n_kozai)^(2/3)
        d1  = 0.75 J2 (3cos^2 i - 1) / ((1-e^2)^1.5 * a1^2)
        a0  = a1 (1 - d1^2/ ... )   (the standard series correction)
        n_brouwer = n_kozai / (1 + d0);  a = (xke / n_brouwer)^(2/3)
    Vectorised; returns km.
    """
    n = rev_day_to_rad_min(n_rev_day)
    e = np.asarray(ecc, dtype=float)
    cosi2 = np.cos(np.radians(np.asarray(inc_deg, dtype=float))) ** 2
    omeosq = 1.0 - e * e
    rteosq = np.sqrt(omeosq)

    ak = (XKE / n) ** (2.0 / 3.0)
    d1 = 0.75 * J2 * (3.0 * cosi2 - 1.0) / (rteosq * omeosq)
    del_ = d1 / (ak * ak)
    adel = ak * (1.0 - del_ ** 2 - del_ * (1.0 / 3.0 + 134.0 * del_ ** 2 / 81.0))
    del_ = d1 / (adel * adel)
    n_unkozai = n / (1.0 + del_)
    ao = (XKE / n_unkozai) ** (2.0 / 3.0)
    return ao * RE


def perigee_alt_km(a_km, ecc):
    return np.asarray(a_km) * (1.0 - np.asarray(ecc)) - RE


def apogee_alt_km(a_km, ecc):
    return np.asarray(a_km) * (1.0 + np.asarray(ecc)) - RE


def ecc_vector(ecc, argp_deg):
    """(e cos w, e sin w): continuous even when e -> 0 (w itself is undefined)."""
    w = np.radians(np.asarray(argp_deg, dtype=float))
    e = np.asarray(ecc, dtype=float)
    return e * np.cos(w), e * np.sin(w)


# --- tangential-burn physics (vis-viva) & Hohmann transfer ------------------
def circ_speed_ms(a_km):
    """Circular orbital speed in m/s: v_c = sqrt(mu / a) * 1000."""
    return np.sqrt(MU / np.asarray(a_km, dtype=float)) * 1000.0


def da_from_dv_km(a_km, dv_ms):
    """
    First-order tangential burn: da = 2 * a * dv / v_c.
    Valid for small delta_v where da << a.
    """
    return 2.0 * np.asarray(a_km) * np.asarray(dv_ms) / circ_speed_ms(a_km)


def dv_from_da_ms(a_km, da_km):
    """
    First-order tangential burn delta-v in m/s from semi-major axis shift:
        dv = |da| * v_c / (2 * a)
    NOTE: This is a single-impulse differential approximation for small circular orbit changes (da << a).
    For exact finite two-burn circular orbit transfers, use hohmann_transfer_dv_ms(r1, r2).
    """
    return np.abs(np.asarray(da_km)) * circ_speed_ms(a_km) / (2.0 * np.asarray(a_km))


first_order_tangential_dv_ms = dv_from_da_ms


def hohmann_transfer_dv_ms(r1_km, r2_km, mu=MU):
    """
    Exact two-impulse Hohmann transfer delta-v between circular orbits of radius r1 and r2.
    Returns total delta-v (|dv1| + |dv2|) in m/s.
    """
    r1 = np.asarray(r1_km, dtype=float)
    r2 = np.asarray(r2_km, dtype=float)
    v1 = np.sqrt(mu / r1)
    v2 = np.sqrt(mu / r2)
    dv1 = v1 * (np.sqrt(2.0 * r2 / (r1 + r2)) - 1.0)
    dv2 = v2 * (1.0 - np.sqrt(2.0 * r1 / (r1 + r2)))
    return (np.abs(dv1) + np.abs(dv2)) * 1000.0


# --- regime classification ---------------------------------------------------
LEO, MEO, GEO, OTHER = "LEO", "MEO", "GEO", "OTHER"
FORECAST_REGIMES = (LEO, MEO, GEO)

GEO_BAND_KM = 1500.0        # |a - GEO_A| <= this  => GEO-like (incl. drifting / relocating)
GEO_STATION_KEPT_KM = 150.0 # tighter band => treated as station-kept
GEO_MAX_INC = 20.0          # inclined-orbit GEOs reach ~15 deg; leave margin


def classify_regime(a_km, ecc, inc_deg):
    """Return dict(regime, forecast_supported, station_kept, reason)."""
    a, e, i = float(a_km), float(ecc), float(inc_deg)
    perigee = a * (1 - e) - RE
    apogee = a * (1 + e) + 0.0 - RE

    if abs(a - GEO_A) <= GEO_BAND_KM and e < 0.05 and i <= GEO_MAX_INC:
        return dict(regime=GEO, forecast_supported=True,
                    station_kept=abs(a - GEO_A) <= GEO_STATION_KEPT_KM,
                    reason="GEO-like")
    if e < 0.1 and 150.0 <= perigee and apogee <= 2000.0:
        return dict(regime=LEO, forecast_supported=True, station_kept=None,
                    reason="LEO")
    if e < 0.1 and perigee >= 2000.0 and apogee <= 34000.0:
        return dict(regime=MEO, forecast_supported=True, station_kept=None,
                    reason="MEO")
    return dict(regime=OTHER, forecast_supported=False, station_kept=None,
                reason=f"unsupported orbit (a={a:.0f} km, e={e:.3f}, i={i:.1f} deg, "
                       f"perigee={perigee:.0f} km, apogee={apogee:.0f} km)")
