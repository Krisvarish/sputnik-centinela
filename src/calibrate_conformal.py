"""
calibrate_conformal.py - split-conformal intervals for the FINAL forecaster.

For each (regime, target, horizon): q = finite-sample-corrected quantile of
|true - final_forecast| over held-out CALIBRATION satellites; interval = point +- q.
  * for the ML-corrected cell (LEO a_km 7d) the interval is calibrated on the
    physics BASELINE's errors and centred on the ML point (conservative, stable)
  * elsewhere calib + fit satellites are used (fit sats are untouched when no
    model was trained on them), which fixes thin calibration for MEO/GEO
Then coverage is MEASURED on the untouched test satellites - we report what we
observe (overall + per-satellite spread), not a theoretical guarantee.

    python src/calibrate_conformal.py --level 0.9
"""
import argparse
import json
import os

import joblib
import numpy as np
import pandas as pd

from forecast_data import HORIZONS
from ml_residual_leo import attach_sw, calib_split, load_sw
from forecaster import PRODUCT_TARGETS
from paths import ART, DATA, WORK


def final_pred(D, reg, tg, h, sel, models):
    cand = sel.get(f"{reg}|{tg}|{h}", "persist")
    base = D[f"{tg}__{cand}__h{h}"]
    if reg == "LEO" and tg == "a_km" and h in models:
        m = models[h]
        X = D.copy()
        X["f_pred_delta"] = base - D["a_km__last"]
        return base + m["lam"] * m["model"].predict(X[m["cols"]])
    return base


def cell_scores(C, tg, h, cand, pred, method, floor):
    """Conformity scores; 'norm' divides by (floor + |baseline's predicted change|)."""
    err = (C[f"{tg}__true__h{h}"] - pred).abs().values
    if method == "abs":
        return err, np.ones(len(err))
    s = floor + (C[f"{tg}__{cand}__h{h}"] - C[f"{tg}__last"]).abs().values
    return err / s, s


def choose_method(C, tg, h, cand, pred, level, floor):
    """2-fold CV over calibration SATELLITES only: pick the method whose held-out
    per-satellite coverage deviates least from the target (test set never used)."""
    sats = sorted(C["norad_id"].unique())
    if len(sats) < 6:
        return "abs"
    folds = (set(sats[0::2]), set(sats[1::2]))
    best, best_dev = "abs", np.inf
    for method in ("abs", "norm"):
        sc, _ = cell_scores(C, tg, h, cand, pred, method, floor)
        sc = pd.Series(sc, index=C.index)
        devs = []
        for fit, hold in ((folds[0], folds[1]), (folds[1], folds[0])):
            fit_m = C["norad_id"].isin(fit).values
            q = conformal_q(sc[fit_m].values, level)
            if np.isnan(q):
                continue
            hold_m = ~fit_m
            cov = (sc[hold_m] <= q).groupby(C.loc[hold_m, "norad_id"].values).mean()
            devs += list((cov - level).abs())
        if devs and np.mean(devs) < best_dev:
            best, best_dev = method, float(np.mean(devs))
    return best


def conformal_q(r, level):
    n = len(r)
    if n < 20:
        return np.nan
    k = int(np.ceil((n + 1) * level))
    r = np.sort(r)
    return float(r[min(k, n) - 1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", default=str(WORK / "samples.pkl"))
    ap.add_argument("--art_dir", default=str(ART))
    ap.add_argument("--selection", default="")
    ap.add_argument("--gate", default="")
    ap.add_argument("--sw_csv", default=str(DATA / "SW-All.csv"))
    ap.add_argument("--level", type=float, default=0.9)
    ap.add_argument("--out", default="")
    a = ap.parse_args()

    a.selection = a.selection or os.path.join(a.art_dir, "baseline_selection.json")
    a.gate = a.gate or os.path.join(a.art_dir, "ml_gate.json")
    a.out = a.out or os.path.join(a.art_dir, "conformal.json")
    if not os.path.exists(a.sw_csv):
        a.sw_csv = ""
    S = pd.read_pickle(a.samples)
    sel = json.load(open(a.selection))
    gate = json.load(open(a.gate)) if os.path.exists(a.gate) else {}
    models = {int(h): joblib.load(os.path.join(a.art_dir, f"ml_leo_a_h{h}.joblib")) for h, g in gate.items() if g.get("ship_ml")}
    if models:
        if not a.sw_csv and any("sw_f107" in m["cols"] for m in models.values()):
            raise SystemExit("Shipped ML uses space-weather features: pass --sw_csv.")
        if a.sw_csv:
            S = attach_sw(S, load_sw(a.sw_csv))
    calib_A = calib_split(S[S["regime"] == "LEO"])

    out = dict(level=a.level, q={}, n_cal={}, n_sats={}, method={}, floor={})
    print(f"{'regime':<6}{'target':<9}{'h':>3}{'n_cal':>7}{'sats':>6}{'method':>7}{'q':>11}"
          f"{'test cov':>10}{'sat cov>=.8':>12}{'mean width':>12}   note")
    for reg in sorted(S["regime"].unique()):
        for tg in PRODUCT_TARGETS:
            for h in HORIZONS:
                ml_here = reg == "LEO" and tg == "a_km" and h in models
                # Calibration pool: calib + fit satellites.  The physics baseline has no
                # learned component, so these satellites are clean for it.
                # ML-corrected cell: calibrating on the ML model's own residuals proved
                # unstable (residuals at training-era dates are optimistic and the ML error
                # shifted out of time: 0.74 coverage).  So its interval is calibrated on the
                # BASELINE's errors (large, clean pool) and centred on the ML-improved point;
                # because ML was confirmed to reduce error, this is conservative.  Coverage
                # on the test satellites is measured and reported either way.
                C = S[(S["regime"] == reg) & (S["role"].isin(("calib", "train")))]
                T = S[(S["regime"] == reg) & (S["role"] == "test")]
                tc = f"{tg}__true__h{h}"
                C, T = C.dropna(subset=[tc]), T.dropna(subset=[tc])
                if len(C) == 0 or len(T) == 0:
                    continue
                cand = sel.get(f"{reg}|{tg}|{h}", "persist")
                pc = C[f"{tg}__{cand}__h{h}"] if ml_here else final_pred(C, reg, tg, h, sel, models)
                floor = max(float(np.median(np.abs(C[f"{tg}__{cand}__h{h}"] - C[f"{tg}__last"]))), 1e-9)
                method = choose_method(C, tg, h, cand, pc, a.level, floor)
                sc, _ = cell_scores(C, tg, h, cand, pc, method, floor)
                q = conformal_q(sc, a.level)
                key = f"{reg}|{tg}|{h}"
                out["q"][key] = None if np.isnan(q) else q
                out["n_cal"][key], out["n_sats"][key] = int(len(C)), int(C["norad_id"].nunique())
                out["method"][key], out["floor"][key] = method, floor
                pt = final_pred(T, reg, tg, h, sel, models)
                st, scale = cell_scores(T, tg, h, cand, pt, method, floor)
                hit = pd.Series(st <= q, index=T.index)
                cov = float(hit.mean())
                per_sat = hit.groupby(T["norad_id"].values).mean()
                width = float(np.mean(2 * q * scale))
                note = ("ML pt, baseline-calibrated" if ml_here else "") + (" THIN calib" if C["norad_id"].nunique() < 8 else "")
                print(f"{reg:<6}{tg:<9}{h:>3}{len(C):>7}{C['norad_id'].nunique():>6}{method:>7}{q:>11.5f}"
                      f"{cov:>10.3f}{(per_sat >= 0.8).mean():>12.2f}{width:>12.5f}   {note}")
    json.dump(out, open(a.out, "w"), indent=1)
    print(f"\nSaved {a.out}. 'test cov' should be near {a.level}; 'sat cov>=.8' = share of test "
          f"satellites individually covered >= 80% of the time.")


if __name__ == "__main__":
    main()
