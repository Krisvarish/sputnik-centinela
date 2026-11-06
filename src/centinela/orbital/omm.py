"""
Complete General Perturbations (GP) / Orbit Mean-Elements Message (OMM) parser and normalizer.
Adheres to CCSDS 502.0-B-2 (v2.0) / CCSDS 502.0-B-3 (v3.0) OMM standards and Space-Track / CelesTrak GP schemas.
"""
from dataclasses import dataclass, asdict, field
from datetime import datetime, timezone
import hashlib
import math
from typing import Any, Dict, Optional, Tuple, Union

import orbit_physics as op

# Earth constants (WGS-72)
RE_KM = op.RE  # 6378.135 km
MU_KM3_S2 = op.MU  # 398600.8 km^3/s^2


@dataclass
class OMMRecord:
    # 1. Object Identity
    object_name: str
    object_id: str
    norad_cat_id: int
    object_type: Optional[str] = "PAYLOAD"
    classification_type: str = "U"
    country_code: Optional[str] = None
    site: Optional[str] = None
    launch_date: Optional[str] = None
    decay_date: Optional[str] = None

    # 2. OMM / Source Metadata
    ccsds_omm_vers: str = "3.0"
    comment: Optional[str] = None
    originator: Optional[str] = None
    center_name: Optional[str] = "EARTH"
    ref_frame: str = "TEME"
    time_system: str = "UTC"
    mean_element_theory: str = "SGP4"
    epoch: str = ""  # ISO-8601 UTC string (e.g. "2026-11-04T21:47:35.613312")
    creation_date: Optional[str] = None
    element_set_no: int = 999
    rev_at_epoch: int = 0
    source: str = "celestrak"  # celestrak, spacetrack, manual
    source_format: str = "OMM_JSON"  # OMM_JSON, OMM_CSV, TLE
    ingested_at_utc: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

    # 3. Mean Orbital Elements & Drag Parameters
    mean_motion: float = 0.0  # revolutions per day
    eccentricity: float = 0.0  # dimensionless
    inclination: float = 0.0  # degrees
    ra_of_asc_node: float = 0.0  # degrees (RAAN)
    arg_of_pericenter: float = 0.0  # degrees (argument of perigee)
    mean_anomaly: float = 0.0  # degrees
    bstar: float = 0.0  # 1/Earth-radii drag coefficient
    mean_motion_dot: float = 0.0  # rev/day^2
    mean_motion_ddot: float = 0.0  # rev/day^3
    ephemeris_type: int = 0

    # 4. Derived Quantities (WGS-72 Brouwer)
    semimajor_axis_km: Optional[float] = None  # Brouwer SMA
    altitude_km: Optional[float] = None  # Mean altitude above WGS-72 geoid (a - R_E)
    period_min: Optional[float] = None  # Derived Keplerian period in minutes
    apoapsis_alt_km: Optional[float] = None
    periapsis_alt_km: Optional[float] = None
    regime: str = "LEO"

    @property
    def has_full_elements(self) -> bool:
        return (
            self.norad_cat_id > 0
            and bool(self.epoch)
            and self.mean_motion > 0.0
            and 0.0 <= self.eccentricity < 1.0
            and self.semimajor_axis_km is not None
        )

    def element_fingerprint(self) -> str:
        """Deterministic 16-hex fingerprint of the primary orbital elements and epoch."""
        payload = (
            f"{self.norad_cat_id}:{self.epoch}:{self.mean_motion:.8f}:"
            f"{self.eccentricity:.8f}:{self.inclination:.6f}:"
            f"{self.ra_of_asc_node:.6f}:{self.arg_of_pericenter:.6f}:"
            f"{self.mean_anomaly:.6f}:{self.bstar:.8e}"
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["has_full_elements"] = self.has_full_elements
        d["element_fingerprint"] = self.element_fingerprint()
        return d

    def to_sgp4_fields(self) -> Dict[str, Any]:
        """
        Format dictionary conforming to sgp4.omm.initialize requirements.
        Ensures the EPOCH string matches sgp4's strict %Y-%m-%dT%H:%M:%S.%f format
        (requiring fractional microsecond digits).
        """
        clean_epoch = (self.epoch or "").rstrip("Z").replace("+00:00", "").replace(" ", "T")
        if clean_epoch and "T" in clean_epoch:
            parts = clean_epoch.split("T")
            if len(parts) == 2:
                date_part, time_part = parts[0], parts[1]
                if "." not in time_part:
                    clean_epoch = f"{date_part}T{time_part}.000000"
                else:
                    sec_part, micro_part = time_part.split(".", 1)
                    clean_epoch = f"{date_part}T{sec_part}.{micro_part[:6]:<06}"
        elif not clean_epoch:
            clean_epoch = "2000-01-01T00:00:00.000000"
        return {
            "CLASSIFICATION_TYPE": self.classification_type or "U",
            "OBJECT_ID": self.object_id or "0000-000A",
            "EPHEMERIS_TYPE": int(self.ephemeris_type),
            "ELEMENT_SET_NO": int(self.element_set_no),
            "REV_AT_EPOCH": int(self.rev_at_epoch),
            "EPOCH": clean_epoch,
            "ARG_OF_PERICENTER": float(self.arg_of_pericenter),
            "BSTAR": float(self.bstar),
            "ECCENTRICITY": float(self.eccentricity),
            "INCLINATION": float(self.inclination),
            "MEAN_ANOMALY": float(self.mean_anomaly),
            "MEAN_MOTION_DDOT": float(self.mean_motion_ddot),
            "MEAN_MOTION_DOT": float(self.mean_motion_dot),
            "MEAN_MOTION": float(self.mean_motion),
            "RA_OF_ASC_NODE": float(self.ra_of_asc_node),
            "NORAD_CAT_ID": int(self.norad_cat_id),
        }


def _safe_float(val: Any, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    try:
        f = float(val)
        return default if math.isnan(f) else f
    except (ValueError, TypeError):
        return default


def _safe_int(val: Any, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        return int(float(val))
    except (ValueError, TypeError):
        return default


def parse_omm_dict(data: Dict[str, Any], source: str = "celestrak") -> OMMRecord:
    """
    Parse a dictionary containing OMM / GP fields (e.g. from CelesTrak or Space-Track)
    into a typed OMMRecord with WGS-72 Brouwer derived physical quantities.
    """
    # Keys can be uppercase (standard OMM) or snake_case
    get = lambda *keys, d=None: next(
        (data[k] for k in keys if k in data and data[k] is not None), d
    )

    norad_id = _safe_int(get("NORAD_CAT_ID", "norad_id", "norad_cat_id", "satnum"))
    name = str(get("OBJECT_NAME", "name", "object_name", d=f"OBJECT-{norad_id}")).strip()
    object_id = str(get("OBJECT_ID", "intl_designator", "object_id", d="")).strip()
    classification = str(get("CLASSIFICATION_TYPE", "classification", d="U")).strip()

    epoch_raw = str(get("EPOCH", "epoch", "datetime", d="")).strip()
    # Normalize ISO format timestamp
    if " " in epoch_raw and "T" not in epoch_raw:
        epoch_raw = epoch_raw.replace(" ", "T")

    mm = _safe_float(get("MEAN_MOTION", "mean_motion", "mean_motion_rev_day"))
    ecc = _safe_float(get("ECCENTRICITY", "eccentricity", "ecc"))
    inc = _safe_float(get("INCLINATION", "inclination", "inc_deg", "inc"))
    raan = _safe_float(get("RA_OF_ASC_NODE", "ra_of_asc_node", "raan", "raan_deg"))
    argp = _safe_float(get("ARG_OF_PERICENTER", "arg_of_pericenter", "argp", "argp_deg"))
    ma = _safe_float(get("MEAN_ANOMALY", "mean_anomaly", "ma", "mean_anomaly_deg"))
    bstar = _safe_float(get("BSTAR", "bstar", "bstar_drag"))
    mm_dot = _safe_float(get("MEAN_MOTION_DOT", "mean_motion_dot", "first_derivative"))
    mm_ddot = _safe_float(get("MEAN_MOTION_DDOT", "mean_motion_ddot"))
    elset = _safe_int(get("ELEMENT_SET_NO", "element_set_no", "elset"), default=999)
    rev_epoch = _safe_int(get("REV_AT_EPOCH", "rev_at_epoch", "rev_num"), default=0)
    eph_type = _safe_int(get("EPHEMERIS_TYPE", "ephemeris_type"), default=0)

    # Calculate Brouwer Semi-Major Axis & Regime via WGS-72
    a_km: Optional[float] = None
    alt_km: Optional[float] = None
    period_min: Optional[float] = None
    apo_km: Optional[float] = None
    peri_km: Optional[float] = None
    regime = "LEO"

    if mm > 0:
        try:
            a_km = float(op.mean_sma_km(mm, ecc, inc))
            alt_km = a_km - RE_KM
            regime_info = op.classify_regime(a_km, ecc, inc)
            regime = regime_info["regime"]
            # Derived Keplerian period T = 2pi * sqrt(a^3 / mu) in minutes
            period_sec = 2.0 * math.pi * math.sqrt(math.pow(a_km, 3) / MU_KM3_S2)
            period_min = period_sec / 60.0
            peri_km = a_km * (1.0 - ecc) - RE_KM
            apo_km = a_km * (1.0 + ecc) - RE_KM
        except Exception:
            pass

    return OMMRecord(
        object_name=name,
        object_id=object_id,
        norad_cat_id=norad_id,
        object_type=str(get("OBJECT_TYPE", "object_type", d="PAYLOAD")),
        classification_type=classification,
        country_code=get("COUNTRY_CODE", "country_code"),
        site=get("SITE", "site"),
        launch_date=get("LAUNCH_DATE", "launch_date"),
        decay_date=get("DECAY_DATE", "decay_date"),
        ccsds_omm_vers=str(get("CCSDS_OMM_VERS", d="3.0")),
        comment=get("COMMENT", "comment"),
        originator=get("ORIGINATOR", "originator"),
        center_name=str(get("CENTER_NAME", d="EARTH")),
        ref_frame=str(get("REF_FRAME", d="TEME")),
        time_system=str(get("TIME_SYSTEM", d="UTC")),
        mean_element_theory=str(get("MEAN_ELEMENT_THEORY", d="SGP4")),
        epoch=epoch_raw,
        creation_date=get("CREATION_DATE", "creation_date"),
        element_set_no=elset,
        rev_at_epoch=rev_epoch,
        source=source,
        source_format="OMM_JSON",
        mean_motion=mm,
        eccentricity=ecc,
        inclination=inc,
        ra_of_asc_node=raan,
        arg_of_pericenter=argp,
        mean_anomaly=ma,
        bstar=bstar,
        mean_motion_dot=mm_dot,
        mean_motion_ddot=mm_ddot,
        ephemeris_type=eph_type,
        semimajor_axis_km=round(a_km, 3) if a_km is not None else None,
        altitude_km=round(alt_km, 2) if alt_km is not None else None,
        period_min=round(period_min, 2) if period_min is not None else None,
        apoapsis_alt_km=round(apo_km, 2) if apo_km is not None else None,
        periapsis_alt_km=round(peri_km, 2) if peri_km is not None else None,
        regime=regime,
    )


def synthesize_omm_from_elements(
    norad_cat_id: Union[int, str],
    name: str,
    a_km: Optional[float],
    inc_deg: Optional[float],
    ecc: Optional[float] = None,
    epoch: Optional[str] = None,
    regime: Optional[str] = None,
    intl_designator: Optional[str] = None,
) -> Optional[OMMRecord]:
    """
    Synthesize a valid OMMRecord conforming to WGS-72 / SGP4 standards from fundamental Keplerian parameters.
    Returns None if physical parameters are insufficient or unphysical (e.g. a <= R_E, inc is None or invalid).
    """
    if a_km is None or inc_deg is None:
        return None
    try:
        a_val = float(a_km)
        inc_val = float(inc_deg)
        if a_val <= RE_KM or not (0.0 <= inc_val <= 180.0):
            return None
    except (ValueError, TypeError):
        return None

    # Compute mean motion (rev/day) from semi-major axis via Kepler's 3rd law
    # T = 2 * pi * sqrt(a^3 / mu)
    # n = 86400 / T
    t_sec = 2.0 * math.pi * math.sqrt(math.pow(a_val, 3) / MU_KM3_S2)
    mean_motion = 86400.0 / t_sec

    ecc_val = _safe_float(ecc, default=0.0005)
    if not (0.0 <= ecc_val < 1.0):
        ecc_val = 0.0005

    # Clean epoch timestamp to comply with SGP4 requirements
    epoch_str = str(epoch or "").strip()
    if not epoch_str:
        epoch_str = datetime.now(timezone.utc).isoformat()
    if " " in epoch_str and "T" not in epoch_str:
        epoch_str = epoch_str.replace(" ", "T")
    if "T" in epoch_str:
        parts = epoch_str.split("T")
        if len(parts) == 2:
            d_part, t_part = parts[0], parts[1]
            if "." not in t_part:
                epoch_str = f"{d_part}T{t_part}.000000"
            else:
                sec_part, micro_part = t_part.split(".", 1)
                epoch_str = f"{d_part}T{sec_part}.{micro_part[:6]:<06}"
    else:
        epoch_str = f"{epoch_str}T00:00:00.000000"

    try:
        nid = int(norad_cat_id)
    except Exception:
        nid = 0

    return parse_omm_dict({
        "NORAD_CAT_ID": nid,
        "OBJECT_NAME": name or f"SAT-{nid}",
        "OBJECT_ID": intl_designator or "",
        "EPOCH": epoch_str,
        "MEAN_MOTION": mean_motion,
        "ECCENTRICITY": ecc_val,
        "INCLINATION": inc_val,
        "RA_OF_ASC_NODE": 0.0,
        "ARG_OF_PERICENTER": 0.0,
        "MEAN_ANOMALY": 0.0,
        "BSTAR": 0.00001,
        "MEAN_ELEMENT_THEORY": "SGP4",
        "COMMENT": "Synthesized mean elements from Brouwer semi-major axis and inclination",
    })

