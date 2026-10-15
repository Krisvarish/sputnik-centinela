"""
PostgreSQL-backed durable job queue implementation.
Uses atomic row-level locking (FOR UPDATE SKIP LOCKED) with lease heartbeat management.
"""
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, or_

from centinela.models.monitoring_job import MonitoringJob
from centinela.models.base import utcnow
from centinela.config import settings


class JobQueue:
    def __init__(self, worker_id: Optional[str] = None):
        self.worker_id = worker_id or settings.WORKER_ID

    def enqueue(
        self,
        db: Session,
        job_type: str,
        payload: Dict[str, Any],
        org_id: Optional[str] = None,
        spacecraft_id: Optional[str] = None,
        import_id: Optional[str] = None,
        priority: int = 10,
        max_attempts: int = 3,
        scheduled_at: Optional[datetime] = None,
    ) -> MonitoringJob:
        """Enqueue a new background task."""
        job = MonitoringJob(
            job_type=job_type,
            status="pending",
            org_id=org_id,
            spacecraft_id=spacecraft_id,
            import_id=import_id,
            payload_json=payload,
            priority=priority,
            max_attempts=max_attempts,
            scheduled_at=scheduled_at or utcnow(),
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        return job

    def recover_expired_leases(self, db: Session) -> int:
        """
        Reset jobs that were leased by a worker that crashed or timed out without heartbeat.
        """
        now = utcnow()
        # Find running jobs where heartbeat is older than lease_timeout_seconds
        stale_threshold = now - timedelta(seconds=settings.WORKER_LEASE_SECONDS)

        stale_jobs = (
            db.query(MonitoringJob)
            .filter(
                MonitoringJob.status == "running",
                or_(
                    MonitoringJob.heartbeat_at < stale_threshold,
                    and_(MonitoringJob.heartbeat_at.is_(None), MonitoringJob.locked_at < stale_threshold)
                )
            )
            .all()
        )

        recovered_count = 0
        for job in stale_jobs:
            if job.attempt_count >= job.max_attempts:
                job.status = "failed"
                job.error_message = f"Job lease expired after {job.attempt_count} attempts; worker failed to heartbeat."
                job.completed_at = now
            else:
                job.status = "pending"
                job.locked_by = None
                job.locked_at = None
                job.heartbeat_at = None
            recovered_count += 1

        if recovered_count > 0:
            db.commit()

        return recovered_count

    def claim_next_job(self, db: Session) -> Optional[MonitoringJob]:
        """
        Atomically claim the next pending job ready to run.
        Uses SKIP LOCKED on PostgreSQL and an atomic conditional UPDATE
        to prevent race conditions across all engines.
        """
        now = utcnow()

        # Build candidate query
        query = (
            db.query(MonitoringJob)
            .filter(
                MonitoringJob.status == "pending",
                MonitoringJob.scheduled_at <= now,
                MonitoringJob.attempt_count < MonitoringJob.max_attempts,
            )
            .order_by(MonitoringJob.priority.asc(), MonitoringJob.scheduled_at.asc())
        )

        if db.bind.dialect.name == "postgresql":
            query = query.with_for_update(skip_locked=True)
            job = query.first()
            if not job:
                return None
            job.status = "running"
            job.locked_by = self.worker_id
            job.locked_at = now
            job.heartbeat_at = now
            job.started_at = now
            job.attempt_count += 1
            db.commit()
            db.refresh(job)
            return job

        # For dialects without row-level SKIP LOCKED (e.g. SQLite), fetch candidates and perform an atomic conditional UPDATE
        candidates = query.limit(20).all()
        for cand in candidates:
            # Atomic conditional update: only succeeds if status is still 'pending'
            rows_updated = (
                db.query(MonitoringJob)
                .filter(
                    MonitoringJob.id == cand.id,
                    MonitoringJob.status == "pending",
                )
                .update(
                    {
                        MonitoringJob.status: "running",
                        MonitoringJob.locked_by: self.worker_id,
                        MonitoringJob.locked_at: now,
                        MonitoringJob.heartbeat_at: now,
                        MonitoringJob.started_at: now,
                        MonitoringJob.attempt_count: cand.attempt_count + 1,
                    },
                    synchronize_session=False,
                )
            )
            if rows_updated == 1:
                db.commit()
                return db.query(MonitoringJob).filter(MonitoringJob.id == cand.id).first()
            else:
                db.rollback()

        return None

    def heartbeat(self, db: Session, job_id: str) -> bool:
        """Send a heartbeat to renew the lease for a running job."""
        job = db.query(MonitoringJob).filter(MonitoringJob.id == job_id, MonitoringJob.locked_by == self.worker_id).first()
        if job and job.status == "running":
            job.heartbeat_at = utcnow()
            db.commit()
            return True
        return False

    def complete_job(self, db: Session, job_id: str, result: Dict[str, Any]) -> None:
        """Mark job as successfully completed."""
        job = db.query(MonitoringJob).filter(MonitoringJob.id == job_id).first()
        if job:
            now = utcnow()
            job.status = "succeeded"
            job.result_json = result
            job.completed_at = now
            job.locked_by = None
            db.commit()

    def fail_job(self, db: Session, job_id: str, error_message: str, retry: bool = True) -> None:
        """Mark job as failed, scheduling a retry if allowed."""
        job = db.query(MonitoringJob).filter(MonitoringJob.id == job_id).first()
        if not job:
            return

        now = utcnow()
        job.error_message = error_message[:2000]

        if retry and job.attempt_count < job.max_attempts:
            # Exponential backoff: 5s, 20s, 60s
            backoff_delay = min(300, 5 * (2 ** (job.attempt_count - 1)))
            job.status = "pending"
            job.scheduled_at = now + timedelta(seconds=backoff_delay)
            job.locked_by = None
            job.locked_at = None
            job.heartbeat_at = None
        else:
            job.status = "failed"
            job.completed_at = now
            job.locked_by = None

        db.commit()


job_queue = JobQueue()
