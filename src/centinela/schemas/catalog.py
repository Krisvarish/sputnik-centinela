"""
Pydantic schemas for public catalog satellites and metadata.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class CatalogSatelliteSummary(BaseModel):
    id: Optional[str] = None
    norad_id: int
    name: str
    intl_designator: Optional[str] = None
    regime: str
    status: str
    last_a_km: Optional[float] = None
    last_alt_km: Optional[float] = None
    last_inc_deg: Optional[float] = None
    last_ecc: Optional[float] = None
    n_events: int = 0
    source: str = "celestrak"
    source_updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class CatalogSatelliteDetail(CatalogSatelliteSummary):
    metadata_json: Dict[str, Any] = Field(default_factory=dict)
    history: List[Dict[str, Any]] = Field(default_factory=list)
    events: List[Dict[str, Any]] = Field(default_factory=list)
    forecast: Optional[Dict[str, Any]] = None
    notes: List[str] = Field(default_factory=list)
    model_version: Optional[str] = None
    as_of: Optional[str] = None
    last_obs: Optional[str] = None
    age_days: Optional[int] = None
    stale: Optional[bool] = None

    model_config = ConfigDict(from_attributes=True)


class CatalogSearchResponse(BaseModel):
    total: int
    items: List[CatalogSatelliteSummary]
    offset: int = 0
    limit: int = 50


class CatalogStatsResponse(BaseModel):
    total_satellites: int
    regimes: Dict[str, int]
    status: Dict[str, int]
    satellites_with_events: int
    total_events: int
    model_version: str
    generated_utc: str
    evaluation: Dict[str, Any]
    limitations: str


class CatalogMetaResponse(BaseModel):
    model_version: str
    n_satellites: int
    generated_utc: Optional[str] = ""
    evaluation: Dict[str, Any] = Field(default_factory=dict)
    limitations: Optional[str] = ""
