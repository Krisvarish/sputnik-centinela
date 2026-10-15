"""
Orbital series preparation, QA filtering, and daily resampling.
"""
from typing import Any, Dict, List, Tuple
import pandas as pd
import numpy as np

import build_series as bs
import orbit_physics as op


def process_raw_records_to_daily_series(
    raw_records: List[Dict[str, Any]],
    norad_id: Any = "00000",
    name: str = "Spacecraft",
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """
    Takes a list of raw observation dictionaries, cleans them using build_series.py logic:
      - drops duplicates
      - applies sanity filter (finite, e<1, n>0)
      - filters isolated spikes
      - computes physical state
      - resamples to one point per day without forward-filling
    Returns (daily_df, summary_stats).
    """
    summary = {
        "total_records": len(raw_records),
        "valid_records": 0,
        "invalid_records": 0,
        "spikes_removed": 0,
        "duplicates_dropped": 0,
        "days_span": 0,
        "errors": [],
        "warnings": [],
        "notes": [],
    }

    if not raw_records:
        summary["errors"].append("No orbital records provided.")
        return pd.DataFrame(), summary

    df = pd.DataFrame(raw_records)

    # Rename known aliases
    ren = {"first_derivative": "ndot", "bstar_drag": "bstar"}
    df = df.rename(columns=ren)

    # Required columns for physical state derivation
    need = ["datetime", "inclination", "raan", "eccentricity", "arg_perigee", "mean_anomaly", "mean_motion"]
    missing = [c for c in need if c not in df.columns]
    if missing:
        summary["errors"].append(f"Missing required orbital columns: {missing}")
        summary["invalid_records"] = len(raw_records)
        return pd.DataFrame(), summary

    for c in ("ndot", "bstar"):
        if c not in df.columns:
            df[c] = 0.0

    if "norad_id" not in df.columns:
        df["norad_id"] = str(norad_id)
    if "name" not in df.columns:
        df["name"] = name

    # Parse datetimes and numbers
    df["datetime"] = pd.to_datetime(df["datetime"], errors="coerce", utc=True)
    num_cols = ["inclination", "raan", "eccentricity", "arg_perigee", "mean_anomaly", "mean_motion", "ndot", "bstar"]
    for c in num_cols:
        df[c] = pd.to_numeric(df[c], errors="coerce")

    # Sanity filter
    initial_len = len(df)
    filtered = bs.sanity_filter(df)
    summary["invalid_records"] = initial_len - len(filtered)

    if filtered.empty:
        summary["errors"].append("All records failed physical sanity bounds (eccentricity, mean motion, or finite dates).")
        return pd.DataFrame(), summary

    # Clean one (isolated spikes removal + duplicate dropping)
    pre_clean_len = len(filtered)
    clean_df, n_spikes = bs.clean_one(filtered)
    summary["spikes_removed"] = n_spikes
    summary["valid_records"] = len(clean_df)
    summary["duplicates_dropped"] = max(0, pre_clean_len - len(clean_df) - n_spikes)

    if clean_df.empty:
        summary["errors"].append("No valid records remain after QA filtering.")
        return pd.DataFrame(), summary

    # Convert to state and daily resample
    state_df = bs.to_state(clean_df)
    daily_df = bs.daily_resample(state_df)

    if not daily_df.empty:
        min_date = daily_df["date"].min()
        max_date = daily_df["date"].max()
        days_span = int((max_date - min_date).days) if pd.notna(min_date) and pd.notna(max_date) else 0
        summary["days_span"] = days_span
        summary["date_range"] = {
            "start": str(min_date.date()) if pd.notna(min_date) else None,
            "end": str(max_date.date()) if pd.notna(max_date) else None,
            "daily_points": len(daily_df),
        }
        if days_span < 21 or len(daily_df) < 8:
            summary["warnings"].append(
                f"Dataset contains {len(daily_df)} daily points across {days_span} days. Trajectory forecasting requires >= 8 observations across 21 days."
            )

    return daily_df, summary
