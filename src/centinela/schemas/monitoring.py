"""
Pydantic schemas for background Monitoring jobs, Health, and Readiness checks.
"""
from datetime import datetime
from typing import Any, Dict, Optional
from pydantic import BaseModel, ConfigDict, Field


class MonitoringJobResponse(BaseModel):
    id: str
    job_type: str
    status: str
    attempt_count: int
    max_attempts: int
    org_id: Optional[str] = None
    spacecraft_id: Optional[str] = None
    import_id: Optional[str] = None
    scheduled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    error_message: Optional[str] = None
    result_json: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)


class HealthResponse(BaseModel):
    ok: bool
    service: str = "Sputnik Centinela"
    version: str = "3.1.0"
    data_dir: str
    data_dir_exists: bool


class ReadinessResponse(BaseModel):
    ok: bool
    service: str = "Sputnik Centinela"
    database_connected: bool
    storage_ready: bool
    models_ready: bool
    checks: Dict[str, Any] = Field(default_factory=dict)
