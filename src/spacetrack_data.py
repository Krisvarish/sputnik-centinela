"""
spacetrack_data.py - choose a diverse training set, then download it politely.

Two stages (so you can inspect the plan before spending hours downloading):

  1) PLAN   one catalog query (cached) -> sample satellites per regime with a
            per-family cap so Starlink etc. cannot dominate  -> catalog_plan.csv
        python src/spacetrack_data.py plan --leo 250 --meo 60 --geo 120

  2) FETCH  download gp_history for each planned satellite -> raw_gp/<norad>.csv
            Resumable (skips finished files) and rate-limited (default one
            request / 13 s  = ~276/hour, under Space-Track's 300/hour limit).
        python src/spacetrack_data.py fetch --days 1095
        (run inside tmux/nohup; re-run any time to resume)

Credentials: export SPACETRACK_USER=... SPACETRACK_PASS=...
Output CSVs go to data/raw_gp/.
"""
import argparse
import csv
import os
import re
import time

import numpy as np
import pandas as pd
import requests

import orbit_physics as op
from paths import CONFIG, DATA, RAW_GP

BASE = "https://www.space-track.org"
RAW_DIR = str(RAW_GP)
LATEST_CACHE = str(DATA / "catalog_latest.json")
PREDICATES = ("NORAD_CAT_ID,OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,"
              "INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,BSTAR,"
              "MEAN_MOTION_DOT,REV_AT_EPOCH")
OUT_COLS = ["norad_id", "name", "intl_designator", "datetime", "inclination", "raan",
            "eccentricity", "arg_perigee", "mean_anomaly", "mean_motion",
            "first_derivative", "bstar_drag", "revolution_number"]


class SpaceTrack:
    def __init__(self, user, password, min_interval=13.0):
        self.user, self.password = user, password
        self.min_interval = min_interval
        self.s = requests.Session()
        self._last = 0.0
        self.login()

    def login(self):
        r = self.s.post(f"{BASE}/ajaxauth/login",
                        data={"identity": self.user, "password": self.password})
        r.raise_for_status()
        if "Login Failed" in r.text or "Failed" in r.text[:200]:
            raise RuntimeError("Space-Track login failed - check credentials")

    def get_json(self, url, retries=5):
        for attempt in range(retries):
            wait = self.min_interval - (time.time() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.time()
            try:
                r = self.s.get(url, timeout=120)
            except requests.RequestException as ex:
                print(f"    network error ({ex}); retry {attempt + 1}/{retries}")
                time.sleep(10 * (attempt + 1))
                continue
            if r.status_code == 429 or r.status_code >= 500:
                back = 60 * (attempt + 1)
                print(f"    HTTP {r.status_code}; backing off {back}s")
                time.sleep(back)
                continue
            if r.status_code in (401, 403) or r.text.lstrip().startswith("<"):
                print("    session expired / blocked; re-login")
                self.login()
                continue
            r.raise_for_status()
            return r.json()
        raise RuntimeError(f"giving up on {url}")

    def latest_payloads(self):
        url = (f"{BASE}/basicspacedata/query/class/gp/DECAY_DATE/null-val/"
               f"OBJECT_TYPE/PAYLOAD/EPOCH/%3Enow-30/orderby/NORAD_CAT_ID asc/format/json")
        return self.get_json(url)

    def history(self, norad, days, use_predicates=True):
        pred = f"predicates/{PREDICATES}/" if use_predicates else ""
        url = (f"{BASE}/basicspacedata/query/class/gp_history/NORAD_CAT_ID/{norad}/"
               f"EPOCH/%3Enow-{days}/orderby/EPOCH asc/{pred}format/json")
        return self.get_json(url)


def family(name):
    m = re.match(r"[A-Z]+", re.sub(r"^[^A-Za-z]+", "", str(name).upper()))
    return m.group(0) if m else "UNK"


def write_history_csv(records, path):
    with open(path, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(OUT_COLS)
        for r in records:
            w.writerow([r["NORAD_CAT_ID"], r["OBJECT_NAME"], r.get("OBJECT_ID", ""),
                        r["EPOCH"].replace("T", " "), r["INCLINATION"],
                        r["RA_OF_ASC_NODE"], r["ECCENTRICITY"], r["ARG_OF_PERICENTER"],
                        r["MEAN_ANOMALY"], r["MEAN_MOTION"],
                        r.get("MEAN_MOTION_DOT", ""), r.get("BSTAR", ""),
                        r.get("REV_AT_EPOCH", "")])
    return len(records)


# ----------------------------------------------------------------- plan ------
def plan(args):
    import json
    if os.path.exists(LATEST_CACHE) and not args.refresh:
        rows = json.load(open(LATEST_CACHE))
        print(f"Using cached {LATEST_CACHE} ({len(rows)} objects)")
    else:
        st = SpaceTrack(*creds())
        rows = st.latest_payloads()
        os.makedirs(DATA, exist_ok=True)
        json.dump(rows, open(LATEST_CACHE, "w"))
        print(f"Fetched {len(rows)} current payloads")

    recs = []
    for r in rows:
        try:
            n, e, i = float(r["MEAN_MOTION"]), float(r["ECCENTRICITY"]), float(r["INCLINATION"])
            a = float(op.mean_sma_km(n, e, i))
        except (KeyError, ValueError, TypeError):
            continue
        info = op.classify_regime(a, e, i)
        if not info["forecast_supported"]:
            continue
        recs.append(dict(norad_id=int(r["NORAD_CAT_ID"]), name=r["OBJECT_NAME"],
                         regime=info["regime"], station_kept=info["station_kept"],
                         a_km=round(a, 1), inc=round(i, 2), ecc=round(e, 5),
                         family=family(r["OBJECT_NAME"])))
    cat = pd.DataFrame(recs)
    print("Eligible by regime:\n", cat["regime"].value_counts().to_string(), "\n")

    rng = np.random.default_rng(args.seed)
    include = set(int(x) for x in args.include.split(",")) if args.include else set()
    quota = {op.LEO: args.leo, op.MEO: args.meo, op.GEO: args.geo}
    picked = []
    for reg, q in quota.items():
        sub = cat[cat["regime"] == reg]
        forced = sub[sub["norad_id"].isin(include)]
        rest = sub[~sub["norad_id"].isin(include)].sample(frac=1.0, random_state=int(rng.integers(1e9)))
        chosen, counts = [forced], {}
        left = q - len(forced)
        for row in rest.itertuples():
            if left <= 0:
                break
            if counts.get(row.family, 0) >= args.family_cap:
                continue
            counts[row.family] = counts.get(row.family, 0) + 1
            chosen.append(pd.DataFrame([row._asdict()]).drop(columns="Index"))
            left -= 1
        picked.append(pd.concat(chosen))
    out = pd.concat(picked).reset_index(drop=True)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    out.to_csv(args.out, index=False)
    print(out.groupby("regime").agg(n=("norad_id", "count"),
                                    families=("family", "nunique")).to_string())
    n = len(out)
    print(f"\nWrote {args.out} ({n} satellites). Download time at "
          f"13 s/request ~ {n * 13 / 3600:.1f} h.")


# ---------------------------------------------------------------- fetch ------
def fetch(args):
    os.makedirs(RAW_DIR, exist_ok=True)
    plan_df = pd.read_csv(args.plan)
    todo = []
    for r in plan_df.itertuples():
        p = os.path.join(RAW_DIR, f"{r.norad_id}.csv")
        if os.path.exists(p) and os.path.getsize(p) > 200:
            continue
        todo.append(r)
    print(f"{len(plan_df) - len(todo)} already downloaded, {len(todo)} to go.")
    if args.max:
        todo = todo[:args.max]
    if not todo:
        return
    st = SpaceTrack(*creds(), min_interval=args.interval)
    log = open(DATA / "fetch_log.csv", "a")
    for k, r in enumerate(todo, 1):
        p = os.path.join(RAW_DIR, f"{r.norad_id}.csv")
        try:
            recs = st.history(r.norad_id, args.days, use_predicates=not args.no_predicates)
            if not recs:
                print(f"[{k}/{len(todo)}] {r.name} ({r.norad_id}): EMPTY")
                log.write(f"{r.norad_id},empty\n")
            else:
                n = write_history_csv(recs, p)
                print(f"[{k}/{len(todo)}] {r.name} ({r.norad_id}): {n} rows")
                log.write(f"{r.norad_id},ok,{n}\n")
        except Exception as ex:                                  # noqa: BLE001
            print(f"[{k}/{len(todo)}] {r.name} ({r.norad_id}): FAILED {ex}")
            log.write(f"{r.norad_id},fail,{str(ex)[:80]}\n")
        log.flush()
    print("\nDone (re-run to resume anything missing). Next: python build_series.py")


def creds():
    u, p = os.environ.get("SPACETRACK_USER"), os.environ.get("SPACETRACK_PASS")
    if not u or not p:
        raise SystemExit("Set SPACETRACK_USER and SPACETRACK_PASS first.")
    return u, p


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("plan")
    p.add_argument("--leo", type=int, default=250)
    p.add_argument("--meo", type=int, default=60)
    p.add_argument("--geo", type=int, default=120)
    p.add_argument("--family_cap", type=int, default=12)
    p.add_argument("--include", default="", help="comma-separated NORAD ids to force in")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--refresh", action="store_true")
    p.add_argument("--out", default=str(CONFIG / "catalog_plan.csv"))
    f = sub.add_parser("fetch")
    f.add_argument("--plan", default=str(CONFIG / "catalog_plan.csv"))
    f.add_argument("--days", type=int, default=1095)
    f.add_argument("--interval", type=float, default=13.0)
    f.add_argument("--max", type=int, default=0, help="limit downloads this run")
    f.add_argument("--no_predicates", action="store_true")
    a = ap.parse_args()
    plan(a) if a.cmd == "plan" else fetch(a)


if __name__ == "__main__":
    main()
