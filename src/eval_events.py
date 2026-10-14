"""
eval_events.py - validate the event detector (it has no training, so any satellites work;
we use the TEST-group satellites for consistency).

 1. INJECTION RECALL: inject physically realistic persistent burns (dv in m/s ->
    da = 2 a dv / v) at random days of REAL series, both signs, and measure recall
    per regime and dv bucket (match = same-sign event within +-2 days).
 2. EVENT RATE on the un-modified series (events per 1000 satellite-days).  Real
    series contain real maneuvers, so this is a rate, NOT a false-alarm rate.
 3. Optional: recall on a user-supplied list of KNOWN maneuvers
        --known known_events.csv   (columns: norad_id,date)

    python src/eval_events.py
"""
import argparse

import numpy as np
import pandas as pd

import orbit_physics as op
from event_detector import detect_events
from forecast_data import assign_groups, family
from paths import SERIES

DVS = [0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 5.0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--series_dir", default=str(SERIES))
    ap.add_argument("--per_sat", type=int, default=12, help="injections per satellite")
    ap.add_argument("--groups", default="test", help="comma list of groups to use, or 'all'")
    ap.add_argument("--known", default="")
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()

    cat = pd.read_csv(f"{a.series_dir}/series_catalog.csv", dtype={"norad_id": str})
    cat = cat[cat["usable"]].copy()
    cat["family"] = cat["name"].map(family)
    grp = assign_groups(cat, seed=a.seed)
    if a.groups != "all":
        want = set(a.groups.split(","))
        cat = cat[cat["norad_id"].map(grp).isin(want)]
    rng = np.random.default_rng(a.seed)
    rows, ev_counts = [], []
    for r in cat.itertuples():
        df = pd.read_csv(f"{a.series_dir}/{r.norad_id}.csv", parse_dates=["date"])
        base_ev = detect_events(df, r.regime)
        ev_counts.append(dict(regime=r.regime, n_events=len(base_ev), days=len(df)))
        base_dates = pd.to_datetime([e["date"] for e in base_ev])
        n = len(df)
        if n < 120:
            continue
        for _ in range(a.per_sat):
            idx = int(rng.integers(60, n - 30))
            if len(base_dates) and (abs((base_dates - df["date"].iloc[idx]).days) <= 6).any():
                continue                                  # don't collide with a real event
            dv = float(rng.choice(DVS)) * float(rng.choice([-1, 1]))
            d2 = df.copy()
            da = float(op.da_from_dv_km(df["a_km"].iloc[idx], dv))
            d2.loc[idx:, "a_km"] += da
            ev = detect_events(d2, r.regime)
            hit = any(abs((pd.Timestamp(e["date"]) - df["date"].iloc[idx]).days) <= 2
                      and np.sign(e["delta_a_km"]) == np.sign(da) for e in ev)
            rows.append(dict(regime=r.regime, dv=abs(dv), hit=hit))
    R = pd.DataFrame(rows)
    print(f"Satellites used: {len(cat)}   injections: {len(R)}\n")
    print("INJECTION RECALL by regime and |dv| (m/s):")
    pt = R.pivot_table(index="regime", columns="dv", values="hit", aggfunc="mean").round(2)
    cnt = R.pivot_table(index="regime", columns="dv", values="hit", aggfunc="size")
    print(pt.to_string())
    print("\n(n injections per cell)\n" + cnt.to_string())
    E = pd.DataFrame(ev_counts).groupby("regime").sum()
    E["events_per_1000_sat_days"] = (1000 * E["n_events"] / E["days"]).round(2)
    print("\nEVENT RATE on unmodified series (includes real maneuvers):")
    print(E.to_string())

    if a.known:
        K = pd.read_csv(a.known, dtype={"norad_id": str})
        hits = tot = 0
        for k in K.itertuples():
            try:
                df = pd.read_csv(f"{a.series_dir}/{k.norad_id}.csv", parse_dates=["date"])
            except FileNotFoundError:
                continue
            reg = cat.set_index("norad_id").get("regime", {}).get(k.norad_id, "LEO") if len(cat) else "LEO"
            ev = detect_events(df, reg)
            tot += 1
            hits += any(abs((pd.Timestamp(e["date"]) - pd.Timestamp(k.date)).days) <= 3 for e in ev)
        print(f"\nKNOWN maneuvers: detected {hits}/{tot} within +-3 days")


if __name__ == "__main__":
    main()
