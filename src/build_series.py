"""
build_series.py - raw TLE/GP history  ->  clean physical daily series.

Reads raw CSVs (legacy `raw_data/*.csv` AND new `raw_gp/*.csv`; same columns),
and for each satellite:
  1. parses + sanity-filters records (finite, e<1, n>0, ...)
  2. removes duplicate / non-monotonic epochs
  3. removes ISOLATED spikes only (a real maneuver is a persistent step and is
     deliberately kept - the event detector needs it)
  4. converts to physical state: mean SMA a (km), inclination, eccentricity
     vector, B*, ndot
  5. keeps ONE record per UTC day (closest to 12:00) and does NOT forward-fill:
     gaps stay gaps, recorded in `gap_days`
Writes series/<norad>.csv and series_catalog.csv.

    python src/build_series.py
"""
import argparse
import glob
import os

import numpy as np
import pandas as pd

import orbit_physics as op
from paths import RAW_GP, RAW_LEGACY, SERIES

MIN_DAYS = 120          # a satellite needs at least this many daily points to be 'usable'
MAX_GAP_DAYS = 20       # ... and no gap longer than this
STABLE_REGIME_FRAC = 0.9


# ---------------------------------------------------------------- loading ----
def load_raw_csv(path):
    df = pd.read_csv(path)
    ren = {"first_derivative": "ndot", "bstar_drag": "bstar"}
    df = df.rename(columns=ren)
    need = ["datetime", "inclination", "raan", "eccentricity", "arg_perigee",
            "mean_anomaly", "mean_motion"]
    missing = [c for c in need if c not in df.columns]
    if missing:
        raise ValueError(f"{path}: missing columns {missing}")
    for c in ("ndot", "bstar"):
        if c not in df.columns:
            df[c] = np.nan
    if "norad_id" not in df.columns:
        df["norad_id"] = os.path.splitext(os.path.basename(path))[0]
    if "name" not in df.columns:
        df["name"] = str(df["norad_id"].iloc[0])
    df["datetime"] = pd.to_datetime(df["datetime"], errors="coerce", utc=True)
    num = ["inclination", "raan", "eccentricity", "arg_perigee", "mean_anomaly",
           "mean_motion", "ndot", "bstar"]
    df[num] = df[num].apply(pd.to_numeric, errors="coerce")
    return df


# ------------------------------------------------------------------- QA ------
def sanity_filter(df):
    ok = (
        df["datetime"].notna()
        & np.isfinite(df[["inclination", "eccentricity", "mean_motion"]]).all(axis=1)
        & (df["mean_motion"] > 0.2) & (df["mean_motion"] < 20)
        & (df["eccentricity"] >= 0) & (df["eccentricity"] < 0.99)
        & (df["inclination"] >= 0) & (df["inclination"] <= 180)
    )
    return df[ok]


def isolated_spike_mask(x, floor, k=6.0, half_win=5):
    """
    True where x[i] is an ISOLATED outlier: it disagrees with both the median
    of the previous and of the next `half_win` points, while those two medians
    agree with each other.  A persistent step (real maneuver) shifts the 'next'
    median too, so it is NOT flagged.  Edge points (<2 neighbours a side) are
    never flagged here - serving handles an unconfirmed newest record separately.
    """
    x = np.asarray(x, dtype=float)
    n = len(x)
    mask = np.zeros(n, dtype=bool)
    for i in range(n):
        prev = x[max(0, i - half_win):i]
        nxt = x[i + 1:i + 1 + half_win]
        if len(prev) < 2 or len(nxt) < 2:
            continue
        both = np.concatenate([prev, nxt])
        mad = 1.4826 * np.median(np.abs(both - np.median(both)))
        thr = max(k * mad, floor)
        mp, mn = np.median(prev), np.median(nxt)
        if abs(x[i] - mp) > thr and abs(x[i] - mn) > thr and abs(mp - mn) < thr / 2:
            mask[i] = True
    return mask


def clean_one(df):
    """Return (clean_df, n_spikes_removed)."""
    df = sanity_filter(df).sort_values("datetime")
    df = df.drop_duplicates(subset="datetime", keep="last").reset_index(drop=True)
    if len(df) < 5:
        return df, 0

    a = op.mean_sma_km(df["mean_motion"], df["eccentricity"], df["inclination"])
    a_floor = 5e-5 * float(np.median(a))             # ~0.35 km LEO, ~2 km GEO
    bad = isolated_spike_mask(a, a_floor)
    bad |= isolated_spike_mask(df["inclination"].values, floor=0.02)
    return df[~bad].reset_index(drop=True), int(bad.sum())


# --------------------------------------------------------- physical state ----
def to_state(df):
    a = op.mean_sma_km(df["mean_motion"], df["eccentricity"], df["inclination"])
    ecx, ecy = op.ecc_vector(df["eccentricity"], df["arg_perigee"])
    out = pd.DataFrame({
        "epoch": pd.to_datetime(df["datetime"], utc=True).dt.tz_localize(None),
        "a_km": a,
        "alt_km": a - op.RE,
        "inc_deg": df["inclination"].values,
        "ecc": df["eccentricity"].values,
        "ecx": ecx, "ecy": ecy,
        "n_rev_day": df["mean_motion"].values,
        "bstar": df["bstar"].values,
        "ndot": df["ndot"].values,
        "raan_deg": df["raan"].values,
        "argp_deg": df["arg_perigee"].values,
        "ma_deg": df["mean_anomaly"].values,
    })
    return out


def daily_resample(state):
    """One record per UTC day: the one closest to 12:00. No forward-fill."""
    s = state.copy()
    s["date"] = s["epoch"].dt.normalize()
    noon = s["date"] + pd.Timedelta(hours=12)
    s["_d"] = (s["epoch"] - noon).abs()
    s = s.sort_values(["date", "_d"]).drop_duplicates("date", keep="first")
    s = s.drop(columns="_d").sort_values("date").reset_index(drop=True)
    s["gap_days"] = s["date"].diff().dt.days.fillna(0).astype(int)
    return s


# -------------------------------------------------------------- catalog ------
def summarize(norad, name, daily, n_spikes):
    if len(daily) == 0:
        return dict(norad_id=norad, name=name, n_days=0, usable=False,
                    regime="NONE", regime_stable=False)
    per_pt = [op.classify_regime(r.a_km, r.ecc, r.inc_deg)["regime"]
              for r in daily.itertuples()]
    vc = pd.Series(per_pt).value_counts()
    regime = vc.index[0]
    frac = float(vc.iloc[0]) / len(per_pt)
    med = daily.median(numeric_only=True)
    info = op.classify_regime(med["a_km"], med["ecc"], med["inc_deg"])
    span = int((daily["date"].iloc[-1] - daily["date"].iloc[0]).days)
    max_gap = int(daily["gap_days"].max())
    stable = (frac >= STABLE_REGIME_FRAC) and regime == info["regime"]
    usable = (len(daily) >= MIN_DAYS and max_gap <= MAX_GAP_DAYS and stable
              and info["forecast_supported"])
    return dict(norad_id=norad, name=name, regime=info["regime"],
                station_kept=info["station_kept"], regime_stable=stable,
                regime_frac=round(frac, 3), n_days=len(daily), span_days=span,
                max_gap_days=max_gap, spikes_removed=n_spikes,
                median_a_km=round(float(med["a_km"]), 2),
                median_inc=round(float(med["inc_deg"]), 3),
                median_ecc=round(float(med["ecc"]), 6),
                first_date=str(daily["date"].iloc[0].date()),
                last_date=str(daily["date"].iloc[-1].date()),
                usable=bool(usable))


def build_all(raw_dirs, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    files = []
    for d in raw_dirs:
        files += sorted(glob.glob(os.path.join(d, "*.csv")))
    # one satellite may appear in several dirs: concatenate by NORAD id
    frames = {}
    for f in files:
        try:
            df = load_raw_csv(f)
        except Exception as ex:                              # noqa: BLE001
            print(f"  [skip] {f}: {ex}")
            continue
        for norad, g in df.groupby("norad_id"):
            frames.setdefault(str(norad), []).append(g)

    rows = []
    for norad, parts in frames.items():
        df = pd.concat(parts, ignore_index=True)
        name = str(df["name"].iloc[-1])
        clean, n_spk = clean_one(df)
        if len(clean) == 0:
            rows.append(summarize(norad, name, pd.DataFrame(), 0))
            continue
        daily = daily_resample(to_state(clean))
        daily.to_csv(os.path.join(out_dir, f"{norad}.csv"), index=False)
        rows.append(summarize(norad, name, daily, n_spk))

    cat = pd.DataFrame(rows).sort_values(["regime", "norad_id"])
    cat.to_csv(os.path.join(out_dir, "series_catalog.csv"), index=False)
    return cat


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw_dirs", nargs="+", default=[str(RAW_LEGACY), str(RAW_GP)])
    ap.add_argument("--out_dir", default=str(SERIES))
    a = ap.parse_args()
    cat = build_all([d for d in a.raw_dirs if os.path.isdir(d)], a.out_dir)
    print(f"\n{len(cat)} satellites processed, {int(cat['usable'].sum())} usable.\n")
    print(cat.groupby("regime").agg(n=("norad_id", "count"),
                                    usable=("usable", "sum"),
                                    median_days=("n_days", "median")).to_string())
    bad = cat[~cat["usable"]]
    if len(bad):
        print("\nNot usable (first 15):")
        print(bad[["norad_id", "name", "regime", "n_days", "max_gap_days",
                   "regime_stable"]].head(15).to_string(index=False))
    print(f"\nWrote {a.out_dir}/<norad>.csv and series_catalog.csv")


if __name__ == "__main__":
    main()
