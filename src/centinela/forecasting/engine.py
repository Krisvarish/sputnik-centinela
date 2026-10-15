"""
Forecasting engine service wrapping the verified scientific Forecaster.
"""
import os
from typing import Any, Dict, Optional
import pandas as pd

from forecaster import Forecaster
from paths import ART, DATA
import orbit_physics as op

_cached_forecaster: Optional[Forecaster] = None


def get_forecaster() -> Forecaster:
    """Retrieve or initialize singleton Forecaster using artifacts directory."""
    global _cached_forecaster
    if _cached_forecaster is not None:
        return _cached_forecaster

    selection_path = str(ART / "baseline_selection.json")
    gate_path = str(ART / "ml_gate.json")
    conformal_path = str(ART / "conformal.json")
    sw_csv = str(DATA / "SW-All.csv")
    sw_path = sw_csv if os.path.exists(sw_csv) else None

    _cached_forecaster = Forecaster(
        selection=selection_path,
        gate=gate_path,
        model_dir=str(ART),
        conformal=conformal_path,
        sw_csv=sw_path,
    )
    return _cached_forecaster


def generate_forecast(
    daily_df: pd.DataFrame,
    regime: str,
    as_of: Optional[Any] = None
) -> Dict[str, Any]:
    """
    Run trajectory forecast on clean daily series.
    Returns structured forecast dictionary with horizons 1, 7, 14, 30 and conformal intervals.
    """
    if daily_df.empty or len(daily_df) < 2:
        return {
            "supported": False,
            "reason": "insufficient observation points in series",
            "notes": ["At least 8 daily points across 21 days are required for scientific forecasting."],
            "forecasts": None,
        }

    forecaster = get_forecaster()
    res = forecaster.predict(daily_df, regime=regime, as_of=as_of)
    return res
