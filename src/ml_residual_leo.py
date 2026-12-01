"""
ml_residual_leo.py - THE GATE (part 2): does ML add anything on top of physics?

Scope: LEO, target a_km, horizons 7/14/30 (h=1 stays persistence).
Model:  final = baseline + lambda * GBM(features)
  * baseline = the candidate selected on val by eval_baselines.py
  * GBM = sklearn HistGradientBoostingRegressor, L1 loss, small/regularised,
          trained ONLY on 'train' rows (fit satellites, train period)
  * lambda in {0,.25,.5,.75,1} and the feature set (base vs +space-weather) are
    chosen on 'val' rows (tune satellites, val period)
  * GATE 1: lambda>0 is kept only if val skill vs the baseline has a 99%
    cluster-bootstrap CI above 0.
  * GATE 2 (independent confirmation): the same model must ALSO beat the baseline
    (95% CI above 0) on half of the held-out 'calib' satellites ("calib-A", never
    used for training or tuning).  The other half ("calib-B") is reserved for the
    conformal intervals, so confirmation never contaminates calibration.
    Fail either gate  =>  lambda=0, ML is NOT shipped.
  * 'test' rows are touched once, for reporting.

Space weather (optional): download https://celestrak.org/SpaceData/SW-All.csv
  - only OBSERVED/INTERPOLATED rows are used (never PRD/PRM predictions)
  - only TRAILING averages (never the *CENTER81* columns - those use future data)

    python src/ml_residual_leo.py --ml_horizons 7
"""
import argparse
import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

from paths import ART, DATA, WORK

HS = [7, 14, 30]
MIN_CONFIRM_SATS = 5
LAMBDAS = [0.0, 0.25, 0.5, 0.75, 1.0]
BASE_FEATS = ["f_a_slope7", "f_a_slope14", "f_a_slope30", "f_bstar_last", "f_bstar_med14",
              "f_alt", "f_ecc", "f_inc", "f_nobs21", "f_max_step30", "f_pred_delta"]
SW_FEATS = ["sw_f107", "sw_f107_7d", "sw_f107_81", "sw_ap3", "sw_ap30"]


def load_sw(path):
    sw = pd.read_csv(path)
    sw.columns = [c.strip() for c in sw.columns]
    sw["DATE"] = pd.to_datetime(sw["DATE"])
    sw = sw[sw["F10.7_DATA_TYPE"].isin(["OBS", "INT"])].sort_values("DATE")
    o = pd.DataFrame({"DATE": sw["DATE"].values})
    f = sw["F10.7_OBS"].astype(float).values
    o["sw_f107"] = f
    o["sw_f107_7d"] = pd.Series(f).rolling(7, min_periods=3).mean().values
    o["sw_f107_81"] = sw["F10.7_OBS_LAST81"].astype(float).values        # trailing only
    ap = sw["AP_AVG"].astype(float)
    o["sw_ap3"] = ap.rolling(3, min_periods=1).mean().values
    o["sw_ap30"] = ap.rolling(30, min_periods=5).mean().values
    return o


def attach_sw(S, sw):
    """Join trailing space-weather features as-of the origin date (backward only)."""
    S = S.copy()
    S["origin_d"] = pd.to_datetime(S["origin"]).dt.normalize()
    S = pd.merge_asof(S.sort_values("origin_d"), sw.sort_values("DATE"),
                      left_on="origin_d", right_on="DATE", direction="backward")
    return S


def calib_split(S_leo):
    """Deterministic split of LEO calib satellites: A = confirmation, B = conformal."""
    sats = sorted(S_leo.loc[S_leo["role"] == "calib", "norad_id"].unique())
    return set(sats[0::2])


def per_sat(df, e_new, e_base):
    g = pd.DataFrame({"sat": df["norad_id"].values, "n": e_new, "b": e_base}).groupby("sat").sum()
    return g


def skill_ci(g, level=0.95, n_boot=1000, seed=0):
    if len(g) == 0 or g["b"].sum() <= 0:
        return np.nan, np.nan, np.nan
    pooled = 1 - g["n"].sum() / g["b"].sum()
    rng = np.random.default_rng(seed)
    n, b = g["n"].values, g["b"].values
    bt = []
    for _ in range(n_boot):
        ix = rng.integers(0, len(g), len(g))
        if b[ix].sum() > 0:
            bt.append(1 - n[ix].sum() / b[ix].sum())
    q = (1 - level) / 2 * 100
    lo, hi = np.percentile(bt, [q, 100 - q])
    return pooled, lo, hi


def make_model():
    return HistGradientBoostingRegressor(
        loss="absolute_error", max_depth=3, learning_rate=0.05, max_iter=200,
        min_samples_leaf=100, l2_regularization=1.0, random_state=0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", default=str(WORK / "samples.pkl"))
    ap.add_argument("--art_dir", default=str(ART))
    ap.add_argument("--selection", default="", help="default: <art_dir>/baseline_selection.json")
    ap.add_argument("--sw_csv", default=str(DATA / "SW-All.csv"))
    ap.add_argument("--ml_horizons", default="7,14,30",
                    help="horizons where ML is allowed at all (others forced to physics-only)")
    a = ap.parse_args()

    allowed = [int(x) for x in a.ml_horizons.split(",") if x]
    S = pd.read_pickle(a.samples)
    S = S[S["regime"] == "LEO"].copy()
    sel = json.load(open(a.selection or os.path.join(a.art_dir, "baseline_selection.json")))

    feat_sets = {"base": BASE_FEATS}
    if a.sw_csv and os.path.exists(a.sw_csv):
        S = attach_sw(S, load_sw(a.sw_csv))
        feat_sets["base+sw"] = BASE_FEATS + SW_FEATS
        print(f"Space weather joined: {S['sw_f107'].notna().mean():.0%} of rows have F10.7")

    # split calib satellites deterministically into A (confirmation) / B (conformal)
    calib_A = calib_split(S)
    gate = {}
    print(f"\nLEO a_km  |  train rows per horizon ~ {int((S['role'] == 'train').sum())}")
    print(f"{'h':>3} {'baseline':>9} | {'featset':>8} {'lam':>5} {'val skill':>10} {'val 99% lo':>11} -> "
          f"{'confirm lo':>10} {'ship ML?':>8} | {'TEST base MAE':>13} {'TEST final MAE':>14} {'skill vs base [95% CI]':>26} {'vs persist':>11}")
    for h in HS:
        if h not in allowed:
            gate[str(h)] = dict(baseline=sel.get(f"LEO|a_km|{h}", "persist"),
                                ship_ml=False, featset=None, lam=0.0)
            print(f"{h:>3} {'(ML disabled by --ml_horizons)':>40}")
            continue
        cand = sel.get(f"LEO|a_km|{h}", "persist")
        bcol, tcol, pcol = f"a_km__{cand}__h{h}", f"a_km__true__h{h}", f"a_km__persist__h{h}"
        D = S.dropna(subset=[bcol, tcol]).copy()
        D["f_pred_delta"] = D[bcol] - D["a_km__last"]
        D["resid"] = D[tcol] - D[bcol]
        tr, va, te = (D[D["role"] == r] for r in ("train", "val", "test"))

        best = dict(skill=-np.inf, fs=None, lam=0.0, lo=np.nan, model=None)
        for fs, cols in feat_sets.items():
            m = make_model().fit(tr[cols], tr["resid"])
            pv = m.predict(va[cols])
            e_base = (va["resid"]).abs().values
            for lam in LAMBDAS[1:]:
                e_new = (va["resid"].values - lam * pv)
                g = per_sat(va, np.abs(e_new), e_base)
                sk, lo, _ = skill_ci(g, level=0.99, n_boot=500)
                if np.isfinite(lo) and lo > 0 and sk > best["skill"]:
                    best = dict(skill=sk, fs=fs, lam=lam, lo=lo, model=m)
        ship = best["model"] is not None
        conf_lo = np.nan
        if ship:                                        # GATE 2: confirm on calib-A
            ca = D[(D["role"] == "calib") & (D["norad_id"].isin(calib_A))]
            cols = feat_sets[best["fs"]]
            pc = best["model"].predict(ca[cols])
            g2 = per_sat(ca, np.abs(ca["resid"].values - best["lam"] * pc), ca["resid"].abs().values)
            if len(g2) >= MIN_CONFIRM_SATS:
                _, conf_lo, _ = skill_ci(g2, level=0.95, n_boot=500)
            ship = bool(np.isfinite(conf_lo) and conf_lo > 0)
        cl = f"{conf_lo:>10.3f}" if np.isfinite(conf_lo) else f"{'-':>10}"
        row_bits = (f"{h:>3} {cand:>9} | " +
                    (f"{best['fs']:>8} {best['lam']:>5.2f} {best['skill']:>10.3f} {best['lo']:>11.3f} -> {cl} {'YES' if ship else 'NO':>8}"
                     if best["model"] is not None else
                     f"{'-':>8} {0.0:>5.2f} {'-':>10} {'-':>11} -> {cl} {'NO':>8}"))
        # Test evaluation (touched once)
        e_base_t = te["resid"].abs().values
        if ship:
            cols = feat_sets[best["fs"]]
            pt = best["model"].predict(te[cols])
            e_fin = np.abs(te["resid"].values - best["lam"] * pt)
            joblib.dump(dict(model=best["model"], cols=cols, lam=best["lam"], baseline=cand),
                        os.path.join(a.art_dir, f"ml_leo_a_h{h}.joblib"))
        else:
            e_fin = e_base_t
        g = per_sat(te, e_fin, e_base_t)
        sk, lo, hi = skill_ci(g)
        pers = (te[pcol] - te[tcol]).abs().values
        vs_p = 1 - e_fin.sum() / pers.sum()
        print(row_bits + f" | {e_base_t.mean():>13.4f} {e_fin.mean():>14.4f} "
                         f"{sk:>9.3f} [{lo:>6.3f},{hi:>6.3f}] {vs_p:>11.3f}")
        gate[str(h)] = dict(baseline=cand, ship_ml=bool(ship),
                            featset=best["fs"], lam=best["lam"])
    json.dump(gate, open(os.path.join(a.art_dir, "ml_gate.json"), "w"), indent=1)
    print("\nSaved ml_gate.json (ship_ml=false  =>  that horizon is the physics baseline only).")


if __name__ == "__main__":
    main()
