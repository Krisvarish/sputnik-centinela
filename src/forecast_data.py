"""
forecast_data.py - build the leakage-safe forecasting sample table.

One row per (satellite, origin day).  For each target (a_km, inc_deg, ecx, ecy)
and horizon (1,7,14,30 days) it stores the TRUE future value and the output of
every physics baseline, all in physical units.  It also stores tabular features
for the later ML residual.

LEAKAGE CONTROL (both rules apply):
  * satellites are split into fit/tune/calib/test GROUPS (60/15/10/15), by
    FAMILY (e.g. all 12 STARLINKs go to the same group), stratified by regime
  * time split: test origins = last 120 d of data; val origins end 31 d before
    test starts; train origins end 31 d before val starts (embargo = longest
    horizon, so no training target is ever resolved inside val/test).
      group fit  -> origins in the TRAIN period        (role 'train')
      group tune -> origins in the VAL period          (role 'val')
      group calib-> origins in TRAIN+VAL period        (role 'calib')
      group test -> origins in the TEST period         (role 'test')

    python src/forecast_data.py
"""
import argparse
import re

import os

import numpy as np
import pandas as pd

from paths import SERIES, WORK

HORIZONS = [1, 7, 14, 30]
TARGETS = ["a_km", "inc_deg", "ecx", "ecy"]
BASELINES = ["persist", "ts14", "ts30", "drag21"]
STRIDE = 3
MIN_OBS_21 = 8            # data-sufficiency: observations in the last 21 days
GROUP_FRACS = {"fit": 0.60, "tune": 0.15, "calib": 0.10, "test": 0.15}
TEST_DAYS, VAL_DAYS, EMBARGO = 150, 120, 30

_EPOCH0 = pd.Timestamp("2000-01-01")
_tri = {}


def family(name):
    m = re.match(r"[A-Z]+", re.sub(r"^[^A-Za-z]+", "", str(name).upper()))
    return m.group(0) if m else "UNK"


def day_num(dates):
    return ((pd.to_datetime(dates) - _EPOCH0).dt.days).values.astype(int)


# ----------------------------------------------------------- robust fits ----
def theil_sen_slope(t, x):
    n = len(t)
    if n not in _tri:
        _tri[n] = np.triu_indices(n, 1)
    i, j = _tri[n]
    dt = t[j] - t[i]
    ok = dt > 0
    if not ok.any():
        return np.nan
    return float(np.median((x[j] - x[i])[ok] / dt[ok]))


def robust_level(t, x, slope, t0):
    return float(np.median(x - slope * (t - t0)))


# --------------------------------------------------------------- splits -----
def assign_groups(cat, seed=0):
    """Family-aware, regime-stratified assignment of satellites to groups."""
    rng = np.random.default_rng(seed)
    out = {}
    for reg, sub in cat.groupby("regime"):
        fams = sub.groupby("family")["norad_id"].apply(list).to_dict()
        keys = list(fams)
        rng.shuffle(keys)
        keys.sort(key=lambda k: -len(fams[k]))          # big families first, then shuffled ties
        total = len(sub)
        target = {g: f * total for g, f in GROUP_FRACS.items()}
        have = {g: 0 for g in GROUP_FRACS}
        for k in keys:
            g = max(GROUP_FRACS, key=lambda g: target[g] - have[g])
            for nid in fams[k]:
                out[nid] = g
            have[g] += len(fams[k])
    return out


def period_bounds(t_end):
    t_end = pd.Timestamp(t_end)
    test_start = t_end - pd.Timedelta(days=TEST_DAYS)
    val_start = test_start - pd.Timedelta(days=VAL_DAYS)
    return dict(
        test_start=test_start, test_end=t_end - pd.Timedelta(days=max(HORIZONS)),
        val_start=val_start, val_end=test_start - pd.Timedelta(days=EMBARGO + 1),
        train_end=val_start - pd.Timedelta(days=EMBARGO + 1))


def role_for(group, origin, b):
    if group == "fit" and origin <= b["train_end"]:
        return "train"
    if group == "tune" and b["val_start"] <= origin <= b["val_end"]:
        return "val"
    if group == "calib" and origin <= b["val_end"]:
        return "calib"
    if group == "test" and b["test_start"] <= origin <= b["test_end"]:
        return "test"
    return None


# -------------------------------------------------------------- per-sat -----
def origin_record(t, vals, bstar, ecc, idx):
    """
    Baselines + ML features at origin index `idx`, using ONLY data up to and
    including that day.  Shared by training (sat_rows) and serving so the two can
    never drift apart.  Returns None when the data-sufficiency gate fails.
    """
    d0 = t[idx]
    w21 = (t >= d0 - 20) & (t <= d0)
    if w21.sum() < MIN_OBS_21:
        return None
    t21 = t[w21]
    w14 = (t >= d0 - 13) & (t <= d0)
    w30 = (t >= d0 - 29) & (t <= d0)
    a_all = vals["a_km"]
    rec = {}

    for tg in TARGETS:
        x = vals[tg]
        last = x[idx]
        rec[f"{tg}__last"] = last
        fits = {}
        for tag, w in (("ts14", w14), ("ts30", w30)):
            if w.sum() >= 5:
                sl = theil_sen_slope(t[w] - d0, x[w])
                fits[tag] = (sl, robust_level(t[w], x[w], sl, d0))
            else:
                fits[tag] = (0.0, last)
        if tg == "a_km":
            sl = min(theil_sen_slope(t21 - d0, x[w21]), 0.0)   # uncontrolled drag never raises a
            fits["drag21"] = (sl, robust_level(t21, x[w21], sl, d0))
        else:
            fits["drag21"] = (0.0, last)
        for h in HORIZONS:
            rec[f"{tg}__persist__h{h}"] = last
            for tag in ("ts14", "ts30", "drag21"):
                sl, lv = fits[tag]
                rec[f"{tg}__{tag}__h{h}"] = lv + sl * h

    for tag, w in (("7", (t >= d0 - 6) & (t <= d0)), ("14", w14), ("30", w30)):
        rec[f"f_a_slope{tag}"] = (theil_sen_slope(t[w] - d0, a_all[w]) if w.sum() >= 4 else np.nan)
    rec["f_bstar_last"] = bstar[idx]
    rec["f_bstar_med14"] = np.nanmedian(bstar[w14]) if w14.any() else np.nan
    rec["f_alt"] = a_all[idx] - 6378.135
    rec["f_ecc"] = ecc[idx]
    rec["f_inc"] = vals["inc_deg"][idx]
    rec["f_nobs21"] = int(w21.sum())
    da = np.abs(np.diff(a_all[w30]))
    rec["f_max_step30"] = float(da.max()) if len(da) else np.nan
    return rec


def sat_rows(df, norad, name, regime, group, b):
    t = day_num(df["date"])
    vals = {k: df[k].values.astype(float) for k in TARGETS}
    bstar = df["bstar"].values.astype(float)
    ecc = df["ecc"].values.astype(float)
    pos = {d: i for i, d in enumerate(t)}
    rows = []
    for idx in range(len(t)):
        d0 = t[idx]
        if d0 % STRIDE:
            continue
        origin = df["date"].iloc[idx]
        role = role_for(group, origin, b)
        if role is None:
            continue
        rec = origin_record(t, vals, bstar, ecc, idx)
        if rec is None:
            continue
        row = dict(norad_id=norad, name=name, regime=regime, group=group, role=role,
                   origin=origin, family=family(name))
        row.update(rec)
        for tg in TARGETS:
            for h in HORIZONS:
                tp = pos.get(d0 + h)
                row[f"{tg}__true__h{h}"] = vals[tg][tp] if tp is not None else np.nan
        rows.append(row)
    return rows


def build(series_dir, out, seed=0):
    cat = pd.read_csv(f"{series_dir}/series_catalog.csv", dtype={"norad_id": str})
    cat = cat[cat["usable"]].copy()
    cat["family"] = cat["name"].map(family)
    groups = assign_groups(cat, seed)
    t_end = pd.to_datetime(cat["last_date"]).max()
    b = period_bounds(t_end)
    print("Time boundaries:")
    for k, v in b.items():
        print(f"  {k:<11}{v.date()}")
    all_rows = []
    for k, r in enumerate(cat.itertuples(), 1):
        df = pd.read_csv(f"{series_dir}/{r.norad_id}.csv", parse_dates=["date"])
        all_rows += sat_rows(df, r.norad_id, r.name, r.regime, groups[r.norad_id], b)
        if k % 50 == 0:
            print(f"  {k}/{len(cat)} satellites")
    S = pd.DataFrame(all_rows)
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    S.to_pickle(out)
    print(f"\n{len(S)} samples -> {out}")
    print(S.groupby(["regime", "role"]).agg(rows=("norad_id", "size"),
                                            sats=("norad_id", "nunique")).to_string())
    return S


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--series_dir", default=str(SERIES))
    ap.add_argument("--out", default=str(WORK / "samples.pkl"))
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    build(a.series_dir, a.out, a.seed)
