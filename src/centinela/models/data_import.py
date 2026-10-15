"""
DataImport entity tracking customer upload files and validation summaries.
"""
from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, JSON, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid, utcnow


class DataImport(Base, TimestampMixin):
    __tablename__ = "data_imports"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    org_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=False, index=True)
    job_id = Column(String(36), nullable=True, index=True)

    storage_key = Column(String(512), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_size_bytes = Column(Integer, nullable=False, default=0)
    declared_format = Column(String(50), nullable=False, default="tle")  # tle, csv, ephemeris
    detected_format = Column(String(50), nullable=True)

    status = Column(
        String(50),
        nullable=False,
        default="pending",
        index=True
    )  # pending, processing, succeeded, partially_succeeded, failed, cancelled

    validation_summary = Column(JSON, nullable=False, default=dict)
    error_message = Column(String(1000), nullable=True)

    submitted_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    processed_at = Column(DateTime(timezone=True), nullable=True)

    organization = relationship("Organization")
    spacecraft = relationship("Spacecraft", back_populates="imports")
    orbital_records = relationship("OrbitalRecord", back_populates="data_import", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_data_imports_spacecraft_status", "spacecraft_id", "status"),
    )

    def __repr__(self):
        return f"<DataImport id={self.id} file={self.original_filename} status={self.status}>"
