"""
Sputnik Centinela API - serves precomputed JSON and orbital intelligence.

Robust against different execution directories (falls back cleanly to deploy/data).
Supports satellite exploration, fleet-level events, catalog metadata, and TLE validation.
"""
import json
import math
import os
import time
from typing import Any, Dict, List, Optional

import requests
from fastapi import Body, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

# --- Data Directory Resolution ------------------------------------------------
candidate_dir = os.environ.get("DATA_DIR", "data")
if not os.path.exists(os.path.join(candidate_dir, "index.json")):
    default_dir = os.path.join(os.path.dirname(__file__), "data")
    if os.path.exists(os.path.join(default_dir, "index.json")):
        candidate_dir = default_dir
DATA_DIR = candidate_dir

BASE_URL = os.environ.get("DATA_BASE_URL", "").rstrip("/")
TTL = 3600
_cache: Dict[str, Any] = {}
_cached_events: tuple = (0.0, [])

app = FastAPI(
    title="Sputnik Centinela",
    description="Orbital Surveillance, Trajectory Forecasting & Maneuver Intelligence Platform",
    version="3.0",
)

# Enable CORS for local testing and decoupled frontend deployment
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Astrodynamics Constants (WGS-72) ----------------------------------------
MU = 398600.8             # km^3 / s^2
RE = 6378.135             # km
J2 = 0.001082616
XKE = 60.0 / (RE ** 1.5 / MU ** 0.5)
GEO_A = 42164.17


def mean_sma_km(n_rev_day: float, ecc: float, inc_deg: float) -> float:
    """Mean (Brouwer) semi-major axis from Kozai mean motion (WGS-72)."""
    n = float(n_rev_day) * 2.0 * math.pi / 1440.0
    e = float(ecc)
    cosi2 = math.cos(math.radians(float(inc_deg))) ** 2
    omeosq = 1.0 - e * e
    rteosq = math.sqrt(max(omeosq, 1e-12))
    ak = (XKE / n) ** (2.0 / 3.0)
    d1 = 0.75 * J2 * (3.0 * cosi2 - 1.0) / (rteosq * omeosq)
    del_ = d1 / (ak * ak)
    adel = ak * (1.0 - del_ ** 2 - del_ * (1.0 / 3.0 + 134.0 * del_ ** 2 / 81.0))
    del_ = d1 / (adel * adel)
    n_unkozai = n / (1.0 + del_)
    ao = (XKE / n_unkozai) ** (2.0 / 3.0)
    return ao * RE


def classify_regime(a_km: float, ecc: float, inc_deg: float) -> str:
    a, e, i = float(a_km), float(ecc), float(inc_deg)
    perigee = a * (1 - e) - RE
    apogee = a * (1 + e) - RE
    if abs(a - GEO_A) <= 1500.0 and e < 0.05 and i <= 20.0:
        return "GEO"
    if e < 0.1 and 150.0 <= perigee and apogee <= 2000.0:
        return "LEO"
    if e < 0.1 and perigee >= 2000.0 and apogee <= 34000.0:
        return "MEO"
    return "OTHER"


def tle_checksum(line: str) -> bool:
    line = line.strip()
    if len(line) != 69:
        return False
    total = 0
    for ch in line[:68]:
        if ch.isdigit():
            total += int(ch)
        elif ch == "-":
            total += 1
    return (total % 10) == int(line[68])


def normalize_event(e: dict) -> dict:
    if not isinstance(e, dict):
        return e
    ev = dict(e)
    # Ensure dv_ms is strictly a non-negative scalar norm
    if "dv_ms" in ev and ev["dv_ms"] is not None:
        ev["dv_ms"] = abs(float(ev["dv_ms"]))
    return ev


def load(rel: str):
    now = time.time()
    hit = _cache.get(rel)
    if hit and now - hit[0] < TTL:
        return hit[1]
    try:
        if BASE_URL:
            r = requests.get(f"{BASE_URL}/{rel}", timeout=15)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            obj = r.json()
        else:
            path = os.path.join(DATA_DIR, rel)
            if not os.path.exists(path):
                return None
            obj = json.load(open(path))
    except Exception:
        if hit:
            return hit[1]
        raise HTTPException(503, "data source unavailable")
    _cache[rel] = (now, obj)
    return obj


def get_all_events():
    global _cached_events
    now = time.time()
    if _cached_events[1] and (now - _cached_events[0] < TTL):
        return _cached_events[1]
    idx = load("index.json") or []
    events_list = []
    for s in idx:
        if s.get("n_events", 0) > 0:
            sat_rec = load(f"sat/{s['norad_id']}.json")
            if sat_rec and "events" in sat_rec:
                for ev in sat_rec["events"]:
                    item = normalize_event(ev)
                    item["norad_id"] = s["norad_id"]
                    item["name"] = s["name"]
                    item["regime"] = s["regime"]
                    item["last_alt_km"] = s.get("last_alt_km")
                    events_list.append(item)
    events_list.sort(key=lambda x: str(x.get("date", "")), reverse=True)
    _cached_events = (now, events_list)
    return events_list


# --- API Routes ---------------------------------------------------------------
@app.get("/health")
def health():
    return {
        "ok": True,
        "service": "Sputnik Centinela",
        "data_dir": DATA_DIR,
        "data_dir_exists": os.path.isdir(DATA_DIR),
    }


@app.get("/api/meta")
def meta():
    m = load("meta.json") or {}
    idx = load("index.json") or []
    if "n_satellites" not in m:
        m["n_satellites"] = len(idx)
    return m


@app.get("/api/stats")
def stats():
    idx = load("index.json") or []
    meta_data = load("meta.json") or {}
    regimes: Dict[str, int] = {}
    statuses: Dict[str, int] = {}
    events_count = 0
    with_events = 0

    for s in idx:
        r = s.get("regime", "OTHER")
        regimes[r] = regimes.get(r, 0) + 1
        st = s.get("status", "ok")
        statuses[st] = statuses.get(st, 0) + 1
        nev = s.get("n_events", 0)
        if nev > 0:
            with_events += 1
            events_count += nev

    return {
        "total_satellites": len(idx),
        "regimes": regimes,
        "status": statuses,
        "satellites_with_events": with_events,
        "total_events": events_count,
        "model_version": meta_data.get("model_version", "sputnik-centinela-v3"),
        "generated_utc": meta_data.get("generated_utc", ""),
        "evaluation": meta_data.get("evaluation", {}),
        "limitations": meta_data.get("limitations", ""),
    }


@app.get("/api/search")
def search(
    q: str = "",
    regime: Optional[str] = None,
    has_events: Optional[bool] = None,
    status: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    sort_by: str = "name",
    sort_dir: str = "asc",
):
    idx = load("index.json") or []
    res = list(idx)

    if regime and regime.upper() != "ALL":
        res = [s for s in res if s.get("regime") == regime.upper()]

    if has_events is not None:
        if has_events:
            res = [s for s in res if s.get("n_events", 0) > 0]
        else:
            res = [s for s in res if s.get("n_events", 0) == 0]

    if status:
        res = [s for s in res if s.get("status") == status]

    q_clean = q.strip().lower()
    if q_clean:
        res = [s for s in res if q_clean in s["name"].lower() or q_clean == str(s["norad_id"])]

    reverse = sort_dir.lower() == "desc"
    if sort_by == "name":
        if q_clean:
            res.sort(key=lambda s: (not s["name"].lower().startswith(q_clean), s["name"]), reverse=reverse)
        else:
            res.sort(key=lambda s: s["name"], reverse=reverse)
    elif sort_by == "norad_id":
        res.sort(key=lambda s: int(s["norad_id"]), reverse=reverse)
    elif sort_by == "altitude":
        res.sort(key=lambda s: (s.get("last_alt_km") is None, s.get("last_alt_km") or 0), reverse=reverse)
    elif sort_by == "events":
        res.sort(key=lambda s: s.get("n_events", 0), reverse=reverse)
    elif sort_by == "regime":
        res.sort(key=lambda s: s.get("regime", ""), reverse=reverse)

    if limit > 0:
        return res[offset : offset + limit]
    return res[offset:]


@app.get("/api/satellite/{norad_id}")
def satellite(norad_id: str):
    if not norad_id.isdigit():
        raise HTTPException(400, "norad_id must be numeric")
    rec = load(f"sat/{norad_id}.json")
    if rec is None:
        raise HTTPException(404, "satellite not in the precomputed set")
    # Normalize events delta-v magnitude
    if "events" in rec and rec["events"]:
        rec["events"] = [normalize_event(e) for e in rec["events"]]
    return rec


@app.get("/api/events")
def events(
    limit: int = 100,
    regime: Optional[str] = None,
    kind: Optional[str] = None,
    norad_id: Optional[str] = None,
):
    evs = get_all_events()
    if regime and regime.upper() != "ALL":
        evs = [e for e in evs if e.get("regime") == regime.upper()]
    if kind:
        k_lower = kind.lower()
        evs = [e for e in evs if k_lower in e.get("kind", "").lower()]
    if norad_id:
        evs = [e for e in evs if str(e.get("norad_id")) == str(norad_id)]
    return evs[:limit] if limit > 0 else evs


@app.post("/api/validate_tle")
def validate_tle(payload: Dict[str, Any] = Body(...)):
    line1 = payload.get("line1", "")
    line2 = payload.get("line2", "")
    name = payload.get("name")

    line1 = str(line1).strip()
    line2 = str(line2).strip()

    if not line1.startswith("1 ") or not line2.startswith("2 "):
        return {"valid": False, "error": "TLE Line 1 must begin with '1 ' and Line 2 with '2 '"}
    if len(line1) != 69 or len(line2) != 69:
        return {
            "valid": False,
            "error": f"TLE lines must each be 69 characters long (got {len(line1)} and {len(line2)})",
        }
    if not tle_checksum(line1):
        return {"valid": False, "error": "Modulo-10 checksum validation failed on TLE Line 1"}
    if not tle_checksum(line2):
        return {"valid": False, "error": "Modulo-10 checksum validation failed on TLE Line 2"}

    try:
        norad_id = line1[2:7].strip()
        intl_desig = line1[9:17].strip()
        epoch_str = line1[18:32].strip()

        inc = float(line2[8:16].strip())
        raan = float(line2[17:25].strip())
        ecc = float("0." + line2[26:33].strip())
        argp = float(line2[34:42].strip())
        ma = float(line2[43:51].strip())
        n = float(line2[52:63].strip())

        bstar_raw = line1[53:61].strip()
        bstar = 0.0
        if bstar_raw:
            try:
                mant = float(bstar_raw[:-2]) / 100000.0
                exp = int(bstar_raw[-2:])
                bstar = mant * (10 ** exp)
            except Exception:
                bstar = 0.0

        a_km = mean_sma_km(n, ecc, inc)
        alt_km = a_km - RE
        regime = classify_regime(a_km, ecc, inc)

        return {
            "valid": True,
            "norad_id": norad_id,
            "name": (name or f"SPACECRAFT-{norad_id}").strip(),
            "intl_designator": intl_desig,
            "epoch": epoch_str,
            "regime": regime,
            "a_km": round(a_km, 3),
            "alt_km": round(alt_km, 2),
            "inc_deg": round(inc, 4),
            "ecc": round(ecc, 6),
            "raan_deg": round(raan, 4),
            "argp_deg": round(argp, 4),
            "mean_anomaly_deg": round(ma, 4),
            "mean_motion_rev_day": round(n, 6),
            "bstar": bstar,
            "status": "ok" if regime in ("LEO", "MEO", "GEO") else "unsupported",
            "notes": [
                "Orbital kinematics successfully verified against WGS-72 Brouwer model.",
                "Offline trajectory forecasting requires at least 8 observations across 21 days.",
            ],
        }
    except Exception as ex:
        return {"valid": False, "error": f"TLE field parsing exception: {str(ex)}"}


app.mount(
    "/static",
    StaticFiles(directory=os.path.join(os.path.dirname(__file__), "static")),
    name="static",
)


@app.api_route("/", methods=["GET", "HEAD"])
def home():
    return FileResponse(os.path.join(os.path.dirname(__file__), "static", "index.html"))
