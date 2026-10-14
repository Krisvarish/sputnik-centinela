"""
ingest_forecast.py - nightly batch job: elements -> forecasts + events -> static JSON.

    # offline, from the series/ folder you already built (instant demo of ALL satellites)
    python src/ingest_forecast.py --source series

    # live: fetch the last 75 days from Space-Track for every planned satellite
    export SPACETRACK_USER=... SPACETRACK_PASS=...
    python src/ingest_forecast.py --source spacetrack

`artifacts/` must hold: baseline_selection.json, ml_gate.json, ml_leo_a_h7.joblib,
conformal.json (+ optional model_meta.json shown by the app).
Writes  <out>/index.json, <out>/sat/<norad>.json, <out>/meta.json
The public app only ever reads these files - no credentials, no live API calls.
"""
import argparse
import json
import math
import os
import shutil
import time

import numpy as np
import pandas as pd
import requests

import build_series as bs
import orbit_physics as op
from event_detector import detect_events
from forecaster import Forecaster
from paths import ART, CONFIG, DATA, DEPLOY_DATA, SERIES

SW_URL = "https://celestrak.org/SpaceData/SW-All.csv"
MODEL_VERSION = "sputnik-centinela-v3"
HIST_DAYS = 60
EVENT_DAYS = 120


def clean(o):
    if isinstance(o, dict):
        return {str(k): clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, (np.floating, float)):
        return None if (math.isnan(o) or math.isinf(o)) else float(o)
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.bool_,)):
        return bool(o)
    return o


def daily_from_records(recs, name, norad):
    """Space-Track gp_history records -> daily physical series (same code path as training)."""
    df = pd.DataFrame({
        "norad_id": norad, "name": name,
        "datetime": pd.to_datetime([r["EPOCH"] for r in recs], utc=True),
        "inclination": [float(r["INCLINATION"]) for r in recs],
        "raan": [float(r["RA_OF_ASC_NODE"]) for r in recs],
        "eccentricity": [float(r["ECCENTRICITY"]) for r in recs],
        "arg_perigee": [float(r["ARG_OF_PERICENTER"]) for r in recs],
        "mean_anomaly": [float(r["MEAN_ANOMALY"]) for r in recs],
        "mean_motion": [float(r["MEAN_MOTION"]) for r in recs],
        "ndot": [float(r.get("MEAN_MOTION_DOT") or 0) for r in recs],
        "bstar": [float(r.get("BSTAR") or 0) for r in recs]})
    c, _ = bs.clean_one(df)
    return bs.daily_resample(bs.to_state(c)) if len(c) else pd.DataFrame()


def build_record(F, daily, name, norad, as_of):
    tail = daily.tail(14)
    info = op.classify_regime(tail["a_km"].median(), tail["ecc"].median(), tail["inc_deg"].median())
    res = F.predict(daily, info["regime"], as_of=as_of)
    ev = [e for e in detect_events(daily, info["regime"])
          if (pd.Timestamp(as_of) - pd.Timestamp(e["date"])).days <= EVENT_DAYS]
    hist = daily.tail(HIST_DAYS)[["date", "a_km", "inc_deg"]].copy()
    hist["date"] = pd.to_datetime(hist["date"]).dt.strftime("%Y-%m-%d")
    rec = dict(norad_id=str(norad), name=name, regime=info["regime"],
               as_of=str(pd.Timestamp(as_of).date()), model_version=MODEL_VERSION,
               status="ok" if res.get("supported") else "unsupported",
               reason=res.get("reason"), notes=res.get("notes", []),
               last_obs=res.get("origin"), age_days=res.get("age_days"),
               stale=res.get("stale"), last_a_km=res.get("last_a_km"),
               last_alt_km=None if res.get("last_a_km") is None else res["last_a_km"] - op.RE,
               max_step_30d_km=res.get("max_step_30d_km"),
               history=hist.to_dict("records"), events=ev,
               forecast=res.get("forecasts"))
    return clean(rec)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["series", "spacetrack"], required=True)
    ap.add_argument("--series_dir", default=str(SERIES))
    ap.add_argument("--plan", default=str(CONFIG / "catalog_plan.csv"))
    ap.add_argument("--norad", default="", help="comma list to add/force (spacetrack mode)")
    ap.add_argument("--artifacts", default=str(ART))
    ap.add_argument("--sw_csv", default=str(DATA / "SW-All.csv"))
    ap.add_argument("--refresh_sw", action="store_true")
    ap.add_argument("--days", type=int, default=75)
    ap.add_argument("--max_sats", type=int, default=0)
    ap.add_argument("--out", default=str(DEPLOY_DATA))
    a = ap.parse_args()

    if a.refresh_sw or not os.path.exists(a.sw_csv):
        print("Downloading space-weather file ...")
        os.makedirs(os.path.dirname(a.sw_csv) or ".", exist_ok=True)
        r = requests.get(SW_URL, timeout=120)
        r.raise_for_status()
        open(a.sw_csv, "wb").write(r.content)
    art = lambda f: os.path.join(a.artifacts, f)
    F = Forecaster(selection=art("baseline_selection.json"), gate=art("ml_gate.json"),
                   model_dir=a.artifacts, conformal=art("conformal.json"), sw_csv=a.sw_csv)

    os.makedirs(os.path.join(a.out, "sat"), exist_ok=True)
    index = []

    def emit(rec):
        json.dump(rec, open(os.path.join(a.out, "sat", f"{rec['norad_id']}.json"), "w"))
        index.append(dict(norad_id=rec["norad_id"], name=rec["name"], regime=rec["regime"],
                          status=rec["status"], last_alt_km=rec["last_alt_km"],
                          n_events=len(rec["events"])))

    if a.source == "series":
        cat = pd.read_csv(os.path.join(a.series_dir, "series_catalog.csv"), dtype={"norad_id": str})
        cat = cat[cat["n_days"] >= 30]
        if a.max_sats:
            cat = cat.head(a.max_sats)
        # staleness is measured against the dataset SNAPSHOT date, not each satellite's own last
        # observation (otherwise a satellite that stopped reporting weeks ago would look fresh)
        snapshot = pd.to_datetime(cat["last_date"]).max()
        print(f"Snapshot date: {snapshot.date()}")
        for k, r in enumerate(cat.itertuples(), 1):
            daily = pd.read_csv(os.path.join(a.series_dir, f"{r.norad_id}.csv"), parse_dates=["date"])
            emit(build_record(F, daily, r.name, r.norad_id, as_of=snapshot))
            if k % 100 == 0:
                print(f"  {k}/{len(cat)}")
    else:
        from spacetrack_data import SpaceTrack, creds
        plan = pd.read_csv(a.plan, dtype={"norad_id": str})
        todo = list(zip(plan["norad_id"], plan["name"]))
        for x in [s for s in a.norad.split(",") if s]:
            todo.append((x, x))
        if a.max_sats:
            todo = todo[:a.max_sats]
        st = SpaceTrack(*creds(), min_interval=13.0)
        today = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()
        for k, (nid, name) in enumerate(todo, 1):
            try:
                recs = st.history(nid, a.days)
                daily = daily_from_records(recs, name, nid) if recs else pd.DataFrame()
                if len(daily) < 12:
                    print(f"[{k}/{len(todo)}] {name} ({nid}): not enough data, skipped")
                    continue
                emit(build_record(F, daily, recs[-1]["OBJECT_NAME"], nid, as_of=today))
                print(f"[{k}/{len(todo)}] {name} ({nid}) ok")
            except Exception as ex:                                  # noqa: BLE001
                print(f"[{k}/{len(todo)}] {name} ({nid}) FAILED: {ex}")

    json.dump(index, open(os.path.join(a.out, "index.json"), "w"))
    meta = {}
    if os.path.exists(art("model_meta.json")):
        meta = json.load(open(art("model_meta.json")))
    meta.update(generated_utc=time.strftime("%Y-%m-%d %H:%M"), n_satellites=len(index),
                model_version=MODEL_VERSION)
    json.dump(meta, open(os.path.join(a.out, "meta.json"), "w"))
    print(f"\nWrote {len(index)} satellites -> {a.out}/")


if __name__ == "__main__":
    main()
