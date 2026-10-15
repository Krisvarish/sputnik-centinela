"""
Pydantic schemas for orbital mechanics, TLE validation, and trajectory elements.
"""
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class TleValidationRequest(BaseModel):
    line1: str = Field(..., description="TLE Line 1 (69 chars)")
    line2: str = Field(..., description="TLE Line 2 (69 chars)")
    name: Optional[str] = Field(None, description="Spacecraft name / callsign")


class TleValidationResponse(BaseModel):
    valid: bool
    error: Optional[str] = None
    norad_id: Optional[str] = None
    name: Optional[str] = None
    intl_designator: Optional[str] = None
    epoch: Optional[str] = None
    regime: Optional[str] = None
    a_km: Optional[float] = None
    alt_km: Optional[float] = None
    inc_deg: Optional[float] = None
    ecc: Optional[float] = None
    raan_deg: Optional[float] = None
    argp_deg: Optional[float] = None
    mean_anomaly_deg: Optional[float] = None
    mean_motion_rev_day: Optional[float] = None
    bstar: Optional[float] = None
    status: Optional[str] = None
    notes: List[str] = Field(default_factory=list)


class HistoryItem(BaseModel):
    date: str
    a_km: float
    inc_deg: float


class OrbitalRecordResponse(BaseModel):
    id: str
    record_timestamp: datetime
    source_epoch: Optional[str] = None
    source_type: str
    provenance: str
    a_km: float
    alt_km: Optional[float] = None
    inc_deg: float
    ecc: float
    raan_deg: Optional[float] = None
    argp_deg: Optional[float] = None
    mean_anomaly_deg: Optional[float] = None
    mean_motion: Optional[float] = None
    bstar: Optional[float] = None
    ndot: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)
