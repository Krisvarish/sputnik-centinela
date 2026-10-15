"""
Pydantic schemas for Fleet and Watchlist management.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class FleetItemCreate(BaseModel):
    catalog_satellite_id: Optional[str] = None
    norad_id: Optional[int] = None
    spacecraft_id: Optional[str] = None
    org_id: Optional[str] = None
    notes: Optional[str] = None


class FleetItemResponse(BaseModel):
    id: str
    user_id: Optional[str] = None
    org_id: Optional[str] = None
    catalog_satellite_id: Optional[str] = None
    spacecraft_id: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    satellite_info: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)


class FleetExportReport(BaseModel):
    exported_at: str
    total_spacecraft: int
    watchlist_ids: List[str]
    items: List[Dict[str, Any]]
    system_version: str = "sputnik-centinela-v3.1"
