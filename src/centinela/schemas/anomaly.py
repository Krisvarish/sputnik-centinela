"""
Pydantic schemas for Anomaly and Orbit-Change Events.
"""
from typing import Optional, Union
from pydantic import BaseModel, ConfigDict, Field


class AnomalyEventResponse(BaseModel):
    id: Optional[str] = None
    kind: str
    date: str
    prev_obs_date: str
    delta_a_km: float = 0.0
    delta_inc_deg: float = 0.0
    dv_ms: float = Field(..., ge=0.0, description="Non-negative scalar velocity increment magnitude in m/s")
    z: float = Field(0.0, description="Significance z-score relative to causal MAD scale")
    confirmed: bool = True
    note: str = ""
    review_state: str = "unreviewed"
    norad_id: Optional[Union[str, int]] = None
    name: Optional[str] = None
    regime: Optional[str] = None
    last_alt_km: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


class AnomalyReviewUpdate(BaseModel):
    review_state: str = Field(..., pattern="^(unreviewed|reviewed|dismissed)$")
    review_notes: Optional[str] = None
