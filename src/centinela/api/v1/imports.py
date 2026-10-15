"""
Data Import tracking and validation endpoints under /api/v1/imports.
"""
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.data_import import DataImport
from centinela.models.monitoring_job import MonitoringJob
from centinela.auth.dependencies import require_import_access, get_current_user
from centinela.schemas.import_job import DataImportResponse, DataImportDetailResponse
from centinela.models.user import UserProfile

router = APIRouter(prefix="/imports", tags=["Data Imports"])


@router.get("/{id}", response_model=DataImportResponse)
def get_import_status(
    id: str,
    data_import: DataImport = Depends(require_import_access),
    db: Session = Depends(get_db),
):
    """Retrieve processing status and progress for a data import."""
    return data_import


@router.get("/{id}/validation", response_model=Dict[str, Any])
def get_import_validation_summary(
    id: str,
    data_import: DataImport = Depends(require_import_access),
    db: Session = Depends(get_db),
):
    """Retrieve structured validation summary (records total, valid, invalid, errors, warnings)."""
    return {
        "import_id": data_import.id,
        "status": data_import.status,
        "filename": data_import.original_filename,
        "file_size_bytes": data_import.file_size_bytes,
        "detected_format": data_import.detected_format,
        "submitted_at": data_import.submitted_at,
        "processed_at": data_import.processed_at,
        "validation": data_import.validation_summary,
        "error_message": data_import.error_message,
    }


@router.post("/{id}/cancel", response_model=DataImportResponse)
def cancel_import(
    id: str,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancel a pending data import if not yet running."""
    data_import = require_import_access(id, min_role="operator", current_user=current_user, db=db)
    if data_import.status in ("succeeded", "partially_succeeded", "failed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel import in terminal state '{data_import.status}'",
        )

    data_import.status = "cancelled"
    if data_import.job_id:
        job = db.query(MonitoringJob).filter(MonitoringJob.id == data_import.job_id).first()
        if job and job.status == "pending":
            job.status = "cancelled"

    db.commit()
    db.refresh(data_import)
    return data_import
