"""
MonitoringJob entity representing the durable, PostgreSQL-backed background job queue.
"""
from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, JSON, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid, utcnow


class MonitoringJob(Base, TimestampMixin):
    __tablename__ = "monitoring_jobs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    org_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True, index=True)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=True, index=True)
    import_id = Column(String(36), ForeignKey("data_imports.id", ondelete="CASCADE"), nullable=True, index=True)

    job_type = Column(
        String(50),
        nullable=False,
        index=True
    )  # catalog_refresh, import_validation, historical_analysis, forecast_generation, monitoring_check

    status = Column(
        String(50),
        nullable=False,
        default="pending",
        index=True
    )  # pending, running, succeeded, failed, cancelled

    attempt_count = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=3)
    priority = Column(Integer, nullable=False, default=10)  # Lower is higher priority

    payload_json = Column(JSON, nullable=False, default=dict)
    result_json = Column(JSON, nullable=True)
    error_message = Column(String(2000), nullable=True)

    # Distributed locking & leasing
    locked_by = Column(String(100), nullable=True, index=True)  # worker ID
    locked_at = Column(DateTime(timezone=True), nullable=True)
    heartbeat_at = Column(DateTime(timezone=True), nullable=True)
    lease_timeout_seconds = Column(Integer, nullable=False, default=300)

    scheduled_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    organization = relationship("Organization")
    spacecraft = relationship("Spacecraft", back_populates="monitoring_jobs")
    data_import = relationship("DataImport")

    __table_args__ = (
        Index("ix_monitoring_jobs_status_scheduled", "status", "scheduled_at"),
    )

    def __repr__(self):
        return f"<MonitoringJob id={self.id} type={self.job_type} status={self.status} attempts={self.attempt_count}>"
