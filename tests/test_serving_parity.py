"""
Serving must reproduce training-time predictions exactly.
For random test rows it rebuilds the satellite's daily series up to the origin, runs
Forecaster.predict, and compares with baseline(+ML) computed from the sample table.

    python tests/test_serving_parity.py
"""
import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import joblib
import pandas as pd

from calibrate_conformal import final_pred
from forecast_data import HORIZONS
from forecaster import Forecaster
from ml_residual_leo import attach_sw, load_sw
from paths import ART, DATA, SERIES, WORK


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", default=str(WORK / "samples.pkl"))
    ap.add_argument("--series_dir", default=str(SERIES))
    ap.add_argument("--art_dir", default=str(ART))
    ap.add_argument("--sw_csv", default=str(DATA / "SW-All.csv"))
    ap.add_argument("--n", type=int, default=40)
    a = ap.parse_args()
    sw_csv = a.sw_csv if os.path.exists(a.sw_csv) else ""

    S = pd.read_pickle(a.samples)
    sel = json.load(open(os.path.join(a.art_dir, "baseline_selection.json")))
    gpath = os.path.join(a.art_dir, "ml_gate.json")
    gate = json.load(open(gpath)) if os.path.exists(gpath) else {}
    models = {int(h): joblib.load(os.path.join(a.art_dir, f"ml_leo_a_h{h}.joblib"))
              for h, g in gate.items() if g.get("ship_ml")}
    if sw_csv:
        S = attach_sw(S, load_sw(sw_csv))
    F = Forecaster(selection=os.path.join(a.art_dir, "baseline_selection.json"), gate=gpath,
                   model_dir=a.art_dir, conformal="__none__", sw_csv=sw_csv or None)
    rows = S[S["role"] == "test"].sample(min(a.n, int((S["role"] == "test").sum())), random_state=0)
    worst = 0.0
    for idx, r in rows.iterrows():
        df = pd.read_csv(f"{a.series_dir}/{r['norad_id']}.csv", parse_dates=["date"])
        df = df[df["date"] <= pd.Timestamp(r["origin"])]
        res = F.predict(df, r["regime"], as_of=r["origin"])
        assert res["supported"], res
        one = S.loc[[idx]]
        for tg in ("a_km", "inc_deg"):
            for h in HORIZONS:
                want = float(final_pred(one, r["regime"], tg, h, sel, models).iloc[0])
                got = res["forecasts"][tg][h]["point"]
                worst = max(worst, abs(want - got))
                assert abs(want - got) < 1e-6, (r["norad_id"], tg, h, want, got)
    print(f"PARITY OK on {len(rows)} rows (max abs diff {worst:.2e}).")


if __name__ == "__main__":
    main()
