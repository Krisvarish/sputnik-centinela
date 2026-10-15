"""
Pydantic schemas for private Spacecraft registration and operations.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class SpacecraftRegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    custom_id: str = Field(..., min_length=1, max_length=100)
    org_id: str
    catalog_satellite_id: Optional[str] = None
    norad_id: Optional[int] = None
    intl_designator: Optional[str] = None
    operator: Optional[str] = None
    regime: Optional[str] = "OTHER"
    visibility: str = "private"
    monitoring_enabled: bool = True
    mission_metadata: Dict[str, Any] = Field(default_factory=dict)
    config_json: Dict[str, Any] = Field(default_factory=dict)


class SpacecraftUpdateRequest(BaseModel):
    name: Optional[str] = None
    operator: Optional[str] = None
    regime: Optional[str] = None
    status: Optional[str] = None
    monitoring_enabled: Optional[bool] = None
    visibility: Optional[str] = None
    mission_metadata: Optional[Dict[str, Any]] = None
    config_json: Optional[Dict[str, Any]] = None


class SpacecraftResponse(BaseModel):
    id: str
    org_id: str
    catalog_satellite_id: Optional[str] = None
    name: str
    custom_id: str
    intl_designator: Optional[str] = None
    norad_id: Optional[int] = None
    operator: Optional[str] = None
    regime: str
    status: str
    visibility: str
    monitoring_enabled: bool
    last_a_km: Optional[float] = None
    last_alt_km: Optional[float] = None
    last_inc_deg: Optional[float] = None
    last_ecc: Optional[float] = None
    last_obs_date: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SpacecraftDetailResponse(SpacecraftResponse):
    mission_metadata: Dict[str, Any] = Field(default_factory=dict)
    config_json: Dict[str, Any] = Field(default_factory=dict)
    history: List[Dict[str, Any]] = Field(default_factory=list)
    events: List[Dict[str, Any]] = Field(default_factory=list)
    forecast: Optional[Dict[str, Any]] = None
    notes: List[str] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
