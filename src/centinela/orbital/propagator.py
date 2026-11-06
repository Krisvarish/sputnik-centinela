"""
Validated SGP4 / SDP4 orbital propagation and TEME-to-ITRF coordinate transformation.
Adheres to Vallado AIAA-2006-6753, CCSDS OMM, and WGS-72 standards.
"""
from dataclasses import dataclass, asdict
from datetime import datetime, timezone, timedelta
import math
import threading
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
from sgp4.api import Satrec, WGS72, jday
from sgp4 import omm

from centinela.orbital.omm import OMMRecord, parse_omm_dict

# Earth parameters
WGS72_RE_KM = 6378.135
WGS72_FLATTENING = 1.0 / 298.26
# Earth angular rotation rate (rad/s)
OMEGA_EARTH_RAD_S = 7.292115146706979e-5


@dataclass
class PropagatedState:
    norad_id: int
    object_name: str
    element_epoch_utc: str
    requested_time_utc: str
    computed_at_utc: str
    propagation_model: str  # SGP4 or SDP4 (Deep-Space)
    gravity_model: str  # WGS-72
    frame: str  # TEME

    # TEME vectors
    position_teme_km: List[float]  # [x, y, z] km
    velocity_teme_km_s: List[float]  # [vx, vy, vz] km/s
    speed_km_s: float
    radius_km: float

    # Optional Earth-Fixed / Geodetic (PEF / ECEF approximation via IAU-82 GMST rotation)
    has_itrf: bool = False
    position_itrf_km: Optional[List[float]] = None
    velocity_itrf_km_s: Optional[List[float]] = None
    latitude_deg: Optional[float] = None  # Geodetic latitude (-90..+90)
    longitude_deg: Optional[float] = None  # Geodetic longitude (-180..+180)
    altitude_geodetic_km: Optional[float] = None  # Altitude above WGS-72 reference ellipsoid
    earth_fixed_frame: str = "PEF (WGS-72 / IAU-82 GMST)"

    # Status & Diagnostic
    error_code: int = 0
    is_valid: bool = True
    error_message: Optional[str] = None
    freshness_status: str = "RECENT"  # RECENT, STALE, FUTURE, UNKNOWN
    element_age_days: Optional[float] = None
    element_set_fingerprint: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def gmst_radians(jd_ut1: Union[float, datetime], fr_ut1: float = 0.0) -> float:
    """
    Compute Greenwich Mean Sidereal Time (GMST) in radians using IAU-82 standard (Vallado).
    Accepts either (jd_ut1, fr_ut1) floats or a UTC datetime object.
    """
    if isinstance(jd_ut1, datetime):
        dt = jd_ut1.astimezone(timezone.utc) if jd_ut1.tzinfo else jd_ut1.replace(tzinfo=timezone.utc)
        jd, fr = jday(
            dt.year,
            dt.month,
            dt.day,
            dt.hour,
            dt.minute,
            dt.second + dt.microsecond * 1e-6,
        )
        total_jd = jd + fr
    else:
        total_jd = jd_ut1 + fr_ut1
    # Julian centuries since J2000.0 (2000 Jan 1 12h UT1 = JD 2451545.0)
    t_ut1 = (total_jd - 2451545.0) / 36525.0

    # IAU 1982 GMST polynomial (seconds of time)
    sec = (
        24110.54841
        + 8640184.812866 * t_ut1
        + 0.093104 * (t_ut1**2)
        - 6.2e-6 * (t_ut1**3)
    )
    # Convert seconds to radians: (sec % 86400) / 86400 * 2pi
    sec_in_day = sec % 86400.0
    theta_rad = sec_in_day * (2.0 * math.pi / 86400.0)
    return theta_rad % (2.0 * math.pi)


def teme_to_itrf(
    r_teme: Tuple[float, float, float],
    v_teme: Tuple[float, float, float],
    theta_or_dt: Union[float, datetime],
) -> Tuple[Tuple[float, float, float], Tuple[float, float, float]]:
    """
    Transform position and velocity from TEME (True Equator, Mean Equinox)
    to Earth-Centered Earth-Fixed (ECEF) coordinates via Greenwich Mean Sidereal
    Time rotation R_z(theta_GMST82).

    Astrodynamic Frame Distinction (Vallado AIAA 2006-6753 / Option B Disclosure):
    In formal astrodynamics, a pure R_z(GMST82) rotation transforms TEME to
    the Pseudo Earth Fixed (PEF) frame. True ITRF requires applying polar
    motion corrections W(t) and evaluating GMST on UT1 (incorporating EOP delta UT1).
    Because SGP4 has an inherent analytical accuracy limit of ~0.5-2 km,
    polar motion (< 15 m) and delta UT1 (< 400 m) are omitted to avoid
    heavyweight external EOP table dependencies on resource-constrained runtimes.
    This transformation represents the standard SGP4 Earth-fixed PEF approximation.

    Velocity includes the full kinematic transport term:
    v_ECEF = R_z * v_TEME - (omega_E x r_ECEF).
    """
    if isinstance(theta_or_dt, datetime):
        theta_gmst_rad = gmst_radians(theta_or_dt)
    else:
        theta_gmst_rad = float(theta_or_dt)

    ct = math.cos(theta_gmst_rad)
    st = math.sin(theta_gmst_rad)

    x_t, y_t, z_t = r_teme
    vx_t, vy_t, vz_t = v_teme

    # Position rotation: [x, y, z]_ECEF = R_z(theta) * [x, y, z]_TEME
    x_e = x_t * ct + y_t * st
    y_e = -x_t * st + y_t * ct
    z_e = z_t

    # Velocity rotation without transport
    vx_rot = vx_t * ct + vy_t * st
    vy_rot = -vx_t * st + vy_t * ct
    vz_rot = vz_t

    # Transport term: omega x r_ECEF = [-omega * y_e, omega * x_e, 0]
    # v_ECEF = v_rot - (omega x r_ECEF)
    vx_e = vx_rot + OMEGA_EARTH_RAD_S * y_e
    vy_e = vy_rot - OMEGA_EARTH_RAD_S * x_e
    vz_e = vz_rot

    return (x_e, y_e, z_e), (vx_e, vy_e, vz_e)


def ecef_to_geodetic(
    x_km: float,
    y_km: float,
    z_km: float,
    a_km: float = WGS72_RE_KM,
    f: float = WGS72_FLATTENING,
) -> Tuple[float, float, float]:
    """
    Convert ECEF coordinates (km) to Geodetic latitude (deg), longitude (deg),
    and ellipsoidal altitude (km) using Bowring's closed-form algorithm.
    """
    b_km = a_km * (1.0 - f)
    e2 = 2.0 * f - f * f
    ep2 = (a_km**2 - b_km**2) / (b_km**2)

    p = math.hypot(x_km, y_km)
    if p < 1e-6:
        # Near north or south geographic pole
        lat = 90.0 if z_km >= 0 else -90.0
        alt = abs(z_km) - b_km
        return lat, 0.0, alt

    theta = math.atan2(z_km * a_km, p * b_km)
    sin_th = math.sin(theta)
    cos_th = math.cos(theta)

    lat_rad = math.atan2(
        z_km + ep2 * b_km * (sin_th**3),
        p - e2 * a_km * (cos_th**3),
    )
    lon_rad = math.atan2(y_km, x_km)

    sin_lat = math.sin(lat_rad)
    cos_lat = math.cos(lat_rad)
    n = a_km / math.sqrt(1.0 - e2 * (sin_lat**2))

    alt = p / cos_lat - n
    lon_deg = (math.degrees(lon_rad) + 180.0) % 360.0 - 180.0
    lat_deg = math.degrees(lat_rad)

    return lat_deg, lon_deg, alt


class SGP4Propagator:
    """
    Encapsulates validated SGP4/SDP4 propagation for a single satellite.
    Automatically detects Deep-Space orbits (period >= 225m, e.g. GEO).
    """

    def __init__(self, omm_record: OMMRecord):
        self.omm = omm_record
        self.fingerprint = omm_record.element_fingerprint()
        self.sat = Satrec()
        self.init_error: Optional[str] = None
        try:
            fields = omm_record.to_sgp4_fields()
            omm.initialize(self.sat, fields, WGS72)
            # Check deep space via Satrec method flag ('d'=deep space, 'n'=near earth) and Kozai period
            method = getattr(self.sat, "method", None)
            period_min = (2.0 * math.pi / self.sat.no_kozai) if self.sat.no_kozai > 0 else 0.0
            self.is_deep_space = (method == "d") or (period_min >= 225.0)
            self.model_name = "SDP4 (Deep-Space)" if self.is_deep_space else "SGP4"
        except Exception as ex:
            self.init_error = str(ex)
            self.is_deep_space = False
            self.model_name = "SGP4"

    def propagate(self, target_utc: datetime) -> PropagatedState:
        """
        Propagate spacecraft state to explicit target_utc timestamp.
        Returns validated PropagatedState with TEME & Earth-fixed PEF vectors.
        """
        if target_utc.tzinfo is None:
            target_utc = target_utc.replace(tzinfo=timezone.utc)
        else:
            target_utc = target_utc.astimezone(timezone.utc)

        now_utc = datetime.now(timezone.utc).isoformat()

        if self.init_error:
            return PropagatedState(
                norad_id=self.omm.norad_cat_id,
                object_name=self.omm.object_name,
                element_epoch_utc=self.omm.epoch,
                requested_time_utc=target_utc.isoformat(),
                computed_at_utc=now_utc,
                propagation_model=self.model_name,
                gravity_model="WGS-72",
                frame="TEME",
                position_teme_km=[0.0, 0.0, 0.0],
                velocity_teme_km_s=[0.0, 0.0, 0.0],
                speed_km_s=0.0,
                radius_km=0.0,
                is_valid=False,
                error_code=-1,
                error_message=f"Initialization failed: {self.init_error}",
                freshness_status="UNKNOWN",
                element_age_days=None,
                element_set_fingerprint=self.fingerprint,
                earth_fixed_frame="PEF (WGS-72 / IAU-82 GMST)",
            )

        jd, fr = jday(
            target_utc.year,
            target_utc.month,
            target_utc.day,
            target_utc.hour,
            target_utc.minute,
            target_utc.second + target_utc.microsecond * 1e-6,
        )

        err_code, r_teme, v_teme = self.sat.sgp4(jd, fr)

        # Calculate epoch age strictly from element epoch
        age_days: Optional[float] = None
        freshness = "UNKNOWN"
        epoch_str = (self.omm.epoch or "").strip()
        if epoch_str:
            try:
                ep_clean = epoch_str.replace("Z", "+00:00").replace(" ", "T")
                ep_dt = datetime.fromisoformat(ep_clean)
                if ep_dt.tzinfo is None:
                    ep_dt = ep_dt.replace(tzinfo=timezone.utc)
                else:
                    ep_dt = ep_dt.astimezone(timezone.utc)

                age_days = (target_utc - ep_dt).total_seconds() / 86400.0
                if age_days < -0.001:
                    freshness = "FUTURE"
                elif age_days <= 7.0:
                    freshness = "RECENT"
                else:
                    freshness = "STALE"
            except Exception:
                age_days = None
                freshness = "UNKNOWN"

        now_utc = datetime.now(timezone.utc).isoformat()

        if err_code != 0:
            err_msgs = {
                1: "Mean eccentricity out of bounds (<0 or >1)",
                2: "Mean motion < 0",
                3: "Perturbed eccentricity out of bounds",
                4: "Semi-latus rectum < 0",
                5: "Epoch elements decayed",
                6: "Satellite decayed through atmosphere",
            }
            return PropagatedState(
                norad_id=self.omm.norad_cat_id,
                object_name=self.omm.object_name,
                element_epoch_utc=self.omm.epoch,
                requested_time_utc=target_utc.isoformat(),
                computed_at_utc=now_utc,
                propagation_model=self.model_name,
                gravity_model="WGS-72",
                frame="TEME",
                position_teme_km=[0.0, 0.0, 0.0],
                velocity_teme_km_s=[0.0, 0.0, 0.0],
                speed_km_s=0.0,
                radius_km=0.0,
                is_valid=False,
                error_code=err_code,
                error_message=err_msgs.get(err_code, f"SGP4 error {err_code}"),
                freshness_status=freshness,
                element_age_days=round(age_days, 2) if age_days is not None else None,
                element_set_fingerprint=self.fingerprint,
                earth_fixed_frame="PEF (WGS-72 / IAU-82 GMST)",
            )

        radius = math.hypot(r_teme[0], r_teme[1], r_teme[2])
        speed = math.hypot(v_teme[0], v_teme[1], v_teme[2])

        # Coordinate Frame transformation: TEME -> Earth-Fixed (PEF via IAU-82 GMST)
        theta_gmst = gmst_radians(jd, fr)
        r_itrf, v_itrf = teme_to_itrf(r_teme, v_teme, theta_gmst)
        lat_deg, lon_deg, alt_geodetic = ecef_to_geodetic(r_itrf[0], r_itrf[1], r_itrf[2])

        return PropagatedState(
            norad_id=self.omm.norad_cat_id,
            object_name=self.omm.object_name,
            element_epoch_utc=self.omm.epoch,
            requested_time_utc=target_utc.isoformat(),
            computed_at_utc=now_utc,
            propagation_model=self.model_name,
            gravity_model="WGS-72",
            frame="TEME",
            position_teme_km=[round(x, 4) for x in r_teme],
            velocity_teme_km_s=[round(v, 6) for v in v_teme],
            speed_km_s=round(speed, 4),
            radius_km=round(radius, 3),
            has_itrf=True,
            position_itrf_km=[round(x, 4) for x in r_itrf],
            velocity_itrf_km_s=[round(v, 6) for v in v_itrf],
            latitude_deg=round(lat_deg, 4),
            longitude_deg=round(lon_deg, 4),
            altitude_geodetic_km=round(alt_geodetic, 2),
            error_code=0,
            is_valid=True,
            freshness_status=freshness,
            element_age_days=round(age_days, 2) if age_days is not None else None,
            element_set_fingerprint=self.fingerprint,
            earth_fixed_frame="PEF (WGS-72 / IAU-82 GMST)",
        )

    # Alias for convenience
    propagate_at = propagate

    def generate_trajectory(
        self,
        start_utc: datetime,
        duration_seconds: float,
        samples: int = 180,
    ) -> List[Dict[str, Any]]:
        """
        Compute a bounded sequence of timestamped trajectory samples for 3D visualizer.
        """
        samples = max(30, min(720, samples))
        duration_seconds = max(60.0, min(86400.0 * 2, duration_seconds))
        step_sec = duration_seconds / (samples - 1)

        result: List[Dict[str, Any]] = []
        for i in range(samples):
            t = start_utc + timedelta(seconds=i * step_sec)
            st = self.propagate(t)
            result.append(
                {
                    "time": st.requested_time_utc,
                    "offset_sec": round(i * step_sec, 1),
                    "pos_teme": st.position_teme_km,
                    "vel_teme": st.velocity_teme_km_s,
                    "pos_itrf": st.position_itrf_km,
                    "lat": st.latitude_deg,
                    "lon": st.longitude_deg,
                    "alt_km": st.altitude_geodetic_km,
                    "speed_kms": st.speed_km_s,
                    "valid": st.is_valid,
                }
            )
        return result


class TrajectoryService:
    """
    Thread-safe service managing instantiated propagators and cached trajectory arcs.
    """

    def __init__(self, cache_size: int = 256):
        self._propagators: Dict[str, SGP4Propagator] = {}
        self._trajectory_cache: Dict[str, Any] = {}
        self._lock = threading.Lock()
        self.cache_size = cache_size

    def get_or_create_propagator(self, omm_data: Union[OMMRecord, Dict[str, Any]]) -> SGP4Propagator:
        if isinstance(omm_data, dict):
            omm_rec = parse_omm_dict(omm_data)
        else:
            omm_rec = omm_data

        fp = omm_rec.element_fingerprint()
        key = f"{omm_rec.norad_cat_id}:{fp}"
        with self._lock:
            if key not in self._propagators:
                self._propagators[key] = SGP4Propagator(omm_rec)
                if len(self._propagators) > self.cache_size:
                    # Evict oldest entry
                    first_k = next(iter(self._propagators))
                    del self._propagators[first_k]
            return self._propagators[key]

    def get_state(
        self,
        omm_data: Union[OMMRecord, Dict[str, Any]],
        at_utc: Optional[datetime] = None,
    ) -> PropagatedState:
        prop = self.get_or_create_propagator(omm_data)
        target = at_utc or datetime.now(timezone.utc)
        return prop.propagate(target)

    def get_trajectory(
        self,
        omm_data: Union[OMMRecord, Dict[str, Any]],
        start_utc: Optional[datetime] = None,
        duration_seconds: Optional[float] = None,
        samples: int = 180,
    ) -> Dict[str, Any]:
        if isinstance(omm_data, dict):
            omm_rec = parse_omm_dict(omm_data)
        else:
            omm_rec = omm_data

        prop = self.get_or_create_propagator(omm_rec)
        fp = omm_rec.element_fingerprint()

        # Default duration to 1 orbital period if not specified
        if duration_seconds is None or duration_seconds <= 0:
            if omm_rec.period_min and omm_rec.period_min > 0:
                duration_seconds = omm_rec.period_min * 60.0
            else:
                duration_seconds = 5400.0  # 90 minutes fallback

        samples = max(30, min(720, samples))
        duration_seconds = max(60.0, min(86400.0 * 2, duration_seconds))

        # Explicit vs live playback start time handling
        if start_utc is not None:
            start = start_utc.astimezone(timezone.utc) if start_utc.tzinfo else start_utc.replace(tzinfo=timezone.utc)
            # Exact caching key for explicitly requested timestamps
            cache_key = f"{fp}:exact:{start.isoformat()}:{int(duration_seconds)}:{samples}"
        else:
            # Live simulation: canonicalize start time to 30s bucket boundary so samples match reported start
            now_ts = datetime.now(timezone.utc).timestamp()
            bucket_sec = int(now_ts // 30) * 30
            start = datetime.fromtimestamp(bucket_sec, tz=timezone.utc)
            cache_key = f"{fp}:bucket:{bucket_sec}:{int(duration_seconds)}:{samples}"

        with self._lock:
            if cache_key in self._trajectory_cache:
                return self._trajectory_cache[cache_key]

        sample_list = prop.generate_trajectory(start, duration_seconds, samples)

        # Evaluate freshness status at trajectory start
        st0 = prop.propagate(start)

        response = {
            "norad_id": omm_rec.norad_cat_id,
            "object_name": omm_rec.object_name,
            "element_epoch_utc": omm_rec.epoch,
            "element_set_fingerprint": fp,
            "start_time_utc": start.isoformat(),
            "duration_seconds": duration_seconds,
            "samples_count": len(sample_list),
            "step_seconds": round(duration_seconds / max(1, len(sample_list) - 1), 2),
            "propagation_model": prop.model_name,
            "gravity_model": "WGS-72",
            "frame": "TEME",
            "earth_fixed_frame": "PEF (WGS-72 / IAU-82 GMST)",
            "freshness_status": st0.freshness_status,
            "element_age_days": st0.element_age_days,
            "samples": sample_list,
        }

        with self._lock:
            if len(self._trajectory_cache) >= self.cache_size:
                oldest = next(iter(self._trajectory_cache))
                del self._trajectory_cache[oldest]
            self._trajectory_cache[cache_key] = response

        return response

    def clear_cache(self) -> None:
        """Thread-safe cache invalidation for propagators and trajectory arcs."""
        with self._lock:
            self._propagators.clear()
            self._trajectory_cache.clear()


trajectory_service = TrajectoryService()
