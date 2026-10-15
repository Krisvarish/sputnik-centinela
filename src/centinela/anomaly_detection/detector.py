"""
Anomaly and orbit change detection service wrapping event_detector.py.
"""
from typing import Any, Dict, List
import pandas as pd
from event_detector import detect_events


def detect_orbital_changes(
    daily_df: pd.DataFrame,
    regime: str = "LEO",
    z_thr: float = 6.0,
    window_days: int = 120,
) -> List[Dict[str, Any]]:
    """
    Run causal MAD orbit change detection on cleaned daily series.
    Returns normalized list of event dictionaries with non-negative dv_ms.
    """
    if daily_df.empty or len(daily_df) < 15:
        return []

    events = detect_events(daily_df, regime=regime, z_thr=z_thr)

    normalized_events = []
    for ev in events:
        item = dict(ev)
        # Ensure dv_ms is strictly a non-negative scalar
        if "dv_ms" in item and item["dv_ms"] is not None:
            item["dv_ms"] = abs(float(item["dv_ms"]))
        else:
            item["dv_ms"] = 0.0

        if "shift" in item:
            item["shift"] = float(item["shift"])

        normalized_events.append(item)

    return normalized_events
