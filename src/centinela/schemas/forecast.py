"""
Pydantic schemas for Forecast runs and uncertainty intervals.
"""
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ForecastPointDetail(BaseModel):
    point: float
    baseline: float
    baseline_name: str = "persist"
    ml_correction: float = 0.0
    ml_used: bool = False
    lo: Optional[float] = None
    hi: Optional[float] = None


class ForecastResponse(BaseModel):
    supported: bool
    regime: Optional[str] = None
    origin: Optional[str] = None
    age_days: Optional[int] = None
    stale: Optional[bool] = False
    last_a_km: Optional[float] = None
    last_alt_km: Optional[float] = None
    max_step_30d_km: Optional[float] = None
    reason: Optional[str] = None
    notes: List[str] = Field(default_factory=list)
    model_version: str = "sputnik-centinela-v3"
    forecasts: Optional[Dict[str, Dict[str, Any]]] = None

    model_config = ConfigDict(from_attributes=True)
