"""
eval_baselines.py - THE GATE (part 1): do physics baselines beat persistence?

 * candidate per (regime,target,horizon) is SELECTED on the 'val' rows
   (tune satellites, val period) by lowest MAE  -> baseline_selection.json
 * results are REPORTED on the 'test' rows (test satellites, test period)
 * skill = 1 - MAE_method / MAE_persistence   (>0 = better than "nothing changes")
 * 95% CI by cluster bootstrap over SATELLITES (rows of one satellite are not
   independent, so we resample whole satellites)

    python src/eval_baselines.py
"""
import argparse
import json
import os

import numpy as np
import pandas as pd

from forecast_data import BASELINES, HORIZONS, TARGETS
from paths import ART, RESULTS, WORK

UNITS = {"a_km": "km", "inc_deg": "deg", "ecx": "", "ecy": ""}
SCORED = ["a_km", "inc_deg"]           # headline targets; ecx/ecy in results.csv


def abs_err(S, tg, base, h):
    return (S[f"{tg}__{base}__h{h}"] - S[f"{tg}__true__h{h}"]).abs()


def per_sat_sums(S, tg, base, h, ref="persist"):
    e = abs_err(S, tg, base, h)
    r = abs_err(S, tg, ref, h)
    ok = e.notna() & r.notna()
    g = pd.DataFrame({"sat": S.loc[ok, "norad_id"], "e": e[ok], "r": r[ok]}).groupby("sat").agg(
        e=("e", "sum"), r=("r", "sum"), n=("e", "size"))
    return g


def skill_ci(g, n_boot=1000, seed=0, level=0.95):
    if len(g) == 0 or g["r"].sum() <= 0:
        return np.nan, np.nan, np.nan
    pooled = 1 - g["e"].sum() / g["r"].sum()
    rng = np.random.default_rng(seed)
    e, r = g["e"].values, g["r"].values
    boots = []
    for _ in range(n_boot):
        ix = rng.integers(0, len(g), len(g))
        if r[ix].sum() > 0:
            boots.append(1 - e[ix].sum() / r[ix].sum())
    q = (1 - level) / 2 * 100
    lo, hi = np.percentile(boots, [q, 100 - q])
    return pooled, lo, hi


MIN_VAL_SATS = 12   # below this, validation is too small to trust (MEO had 8 and produced a false positive)
SEL_LEVEL = 0.99      # 99% (not 95%): we run ~140 comparisons, so a 95% bar admits
                      # ~3-4 false positives by chance alone (seen on MEO inclination)


def select_on_val(V):
    """
    Persistence is the default.  A candidate replaces it for a (regime,target,
    horizon) ONLY if its skill vs persistence on the validation satellites has a
    99% cluster-bootstrap CI entirely above 0 (and there are >= MIN_VAL_SATS
    satellites).  This stops selection from chasing noise on small val sets.
    """
    sel = {}
    for reg, sub in V.groupby("regime"):
        for tg in TARGETS:
            for h in HORIZONS:
                if h == 1:
                    # Policy, not selection: at 1 day a trend can only add TLE noise (a
                    # val-selected 14-day trend lost on a fresh seed), so persistence it is.
                    sel[f"{reg}|{tg}|{h}"] = "persist"
                    continue
                best, best_skill = "persist", 0.0
                for b in BASELINES:
                    if b == "persist":
                        continue
                    g = per_sat_sums(sub, tg, b, h)
                    if len(g) < MIN_VAL_SATS:
                        continue
                    sk, lo, _ = skill_ci(g, n_boot=500, level=SEL_LEVEL)
                    if np.isfinite(lo) and lo > 0 and sk > best_skill:
                        best, best_skill = b, sk
                sel[f"{reg}|{tg}|{h}"] = best
    return sel


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--samples", default=str(WORK / "samples.pkl"))
    ap.add_argument("--art_dir", default=str(ART))
    ap.add_argument("--out", default=str(RESULTS / "baseline_results.csv"))
    a = ap.parse_args()
    S = pd.read_pickle(a.samples)
    V, T = S[S["role"] == "val"], S[S["role"] == "test"]
    sel = select_on_val(V)
    os.makedirs(a.art_dir, exist_ok=True)
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    json.dump(sel, open(os.path.join(a.art_dir, "baseline_selection.json"), "w"), indent=1)

    rows = []
    for reg in sorted(T["regime"].unique()):
        sub = T[T["regime"] == reg]
        print(f"\n{'=' * 100}\n{reg}   test satellites={sub['norad_id'].nunique()}  test rows={len(sub)}\n{'=' * 100}")
        for tg in TARGETS:
            u = UNITS[tg]
            print(f"\n  target {tg} ({u or 'unitless'})   MAE per method; skill vs persistence with 95% CI")
            print(f"  {'h':>3} " + "".join(f"{b:>11}" for b in BASELINES) +
                  f"{'selected':>10}{'skill':>9}{'CI low':>9}{'CI high':>9}  verdict")
            for h in HORIZONS:
                maes = {b: abs_err(sub, tg, b, h).mean() for b in BASELINES}
                chosen = sel.get(f"{reg}|{tg}|{h}", "persist")
                g = per_sat_sums(sub, tg, chosen, h)
                sk, lo, hi = skill_ci(g)
                verdict = ("BEATS persistence" if lo > 0 else
                           "worse than persistence" if hi < 0 else "no significant difference")
                if chosen == "persist":
                    verdict = "persistence (nothing beat it on val)"
                print(f"  {h:>3} " + "".join(f"{maes[b]:>11.5f}" for b in BASELINES) +
                      f"{chosen:>10}{sk:>9.3f}{lo:>9.3f}{hi:>9.3f}  {verdict}")
                rows.append(dict(regime=reg, target=tg, horizon=h, selected=chosen,
                                 skill=sk, ci_lo=lo, ci_hi=hi, n_sats=len(g),
                                 **{f"mae_{b}": maes[b] for b in BASELINES}))
    pd.DataFrame(rows).to_csv(a.out, index=False)
    print(f"\nSaved {a.out} and {a.art_dir}/baseline_selection.json")


if __name__ == "__main__":
    main()
