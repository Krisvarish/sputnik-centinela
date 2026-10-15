"""
Pydantic schemas for Data Imports and Validation reports.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ValidationSummary(BaseModel):
    total_records: int = 0
    valid_records: int = 0
    invalid_records: int = 0
    spikes_removed: int = 0
    duplicates_dropped: int = 0
    date_range: Optional[Dict[str, Any]] = None
    regime_detected: Optional[str] = None
    errors: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)


class DataImportResponse(BaseModel):
    id: str
    org_id: str
    spacecraft_id: str
    job_id: Optional[str] = None
    original_filename: str
    file_size_bytes: int
    declared_format: str
    detected_format: Optional[str] = None
    status: str
    error_message: Optional[str] = None
    submitted_at: datetime
    processed_at: Optional[datetime] = None
    validation_summary: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)


class DataImportDetailResponse(DataImportResponse):
    validation: Optional[ValidationSummary] = None
