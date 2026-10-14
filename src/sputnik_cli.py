"""
Look up one satellite: regime, forecasts with intervals, and recent orbit-change events.

    python src/sputnik_cli.py --norad 25994 --offline     # from data/series (no network)
    python src/sputnik_cli.py --norad 25994               # live from Space-Track (needs
                                                          # SPACETRACK_USER / SPACETRACK_PASS)
"""
import argparse
import os

import pandas as pd
import requests

from forecaster import Forecaster
from ingest_forecast import SW_URL, build_record, daily_from_records
from paths import DATA, SERIES


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--norad", required=True)
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--days", type=int, default=75)
    ap.add_argument("--sw_csv", default=str(DATA / "SW-All.csv"))
    a = ap.parse_args()

    if not os.path.exists(a.sw_csv):
        if a.offline:
            raise SystemExit(f"{a.sw_csv} missing: run once without --offline, or download SW-All.csv")
        os.makedirs(os.path.dirname(a.sw_csv), exist_ok=True)
        open(a.sw_csv, "wb").write(requests.get(SW_URL, timeout=120).content)
    F = Forecaster(sw_csv=a.sw_csv)

    if a.offline:
        cat = pd.read_csv(SERIES / "series_catalog.csv", dtype={"norad_id": str}).set_index("norad_id")
        if a.norad not in cat.index:
            raise SystemExit(f"NORAD {a.norad} not in {SERIES}")
        name = cat.loc[a.norad, "name"]
        daily = pd.read_csv(SERIES / f"{a.norad}.csv", parse_dates=["date"])
        as_of = daily["date"].iloc[-1]
    else:
        from spacetrack_data import SpaceTrack, creds
        recs = SpaceTrack(*creds(), min_interval=1.0).history(a.norad, a.days)
        if not recs:
            raise SystemExit("no element sets returned for that NORAD id")
        name = recs[-1]["OBJECT_NAME"]
        daily = daily_from_records(recs, name, a.norad)
        as_of = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()

    r = build_record(F, daily, name, a.norad, as_of)
    print(f"\n{r['name']} (NORAD {r['norad_id']})  regime={r['regime']}  mean altitude={r['last_alt_km']:.1f} km")
    print(f"last element set {r['last_obs']}  (age {r['age_days']} d){'  STALE' if r['stale'] else ''}")
    for n in r["notes"]:
        print("  note:", n)
    if r["status"] != "ok":
        print("No forecast:", r["reason"])
    else:
        for tg, unit, d in (("a_km", "km", 3), ("inc_deg", "deg", 4)):
            print(f"\n{tg} ({unit})   horizon   point        ~90% interval          method")
            for h in ("1", "7", "14", "30"):
                p = r["forecast"][tg][h]
                iv = "-" if p["lo"] is None else f"{p['lo']:.{d}f} .. {p['hi']:.{d}f}"
                m = p["baseline_name"] + (" + ML" if p["ml_used"] else "")
                print(f"{'':>14}+{h:>2} d   {p['point']:<12.{d}f} {iv:<24} {m}")
    print(f"\nOrbit-change events (last 120 d): {len(r['events'])}")
    for e in r["events"]:
        print(f"  {e['prev_obs_date']} -> {e['date']}  {e['kind']:<18} da={e['delta_a_km']:+.3f} km  "
              f"di={e['delta_inc_deg']:+.4f} deg  ~dv={e['dv_ms']:.2f} m/s  "
              f"{'confirmed' if e['confirmed'] else 'unconfirmed'}")


if __name__ == "__main__":
    main()
