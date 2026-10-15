"""
Monitoring & Job Queue status endpoints under /api/v1/monitoring.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.monitoring_job import MonitoringJob
from centinela.models.spacecraft import Spacecraft
from centinela.models.user import UserProfile
from centinela.auth.dependencies import get_current_user, require_spacecraft_access
from centinela.schemas.monitoring import MonitoringJobResponse

router = APIRouter(prefix="/monitoring", tags=["Monitoring & Jobs"])


@router.get("/jobs/{id}", response_model=MonitoringJobResponse)
def get_job(
    id: str,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve details and execution progress for a background job."""
    job = db.query(MonitoringJob).filter(MonitoringJob.id == id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    if job.org_id:
        from centinela.auth.dependencies import verify_org_role
        verify_org_role(job.org_id, current_user.id, "viewer", db)

    return job


@router.get("/spacecraft/{spacecraft_id}/jobs", response_model=List[MonitoringJobResponse])
def list_spacecraft_jobs(
    spacecraft_id: str,
    sc: Spacecraft = Depends(require_spacecraft_access),
    db: Session = Depends(get_db),
):
    """List recent background jobs for a private spacecraft."""
    jobs = (
        db.query(MonitoringJob)
        .filter(MonitoringJob.spacecraft_id == spacecraft_id)
        .order_by(MonitoringJob.created_at.desc())
        .limit(20)
        .all()
    )
    return jobs
