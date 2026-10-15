"""
DataSource entity representing configured orbital feeds for spacecraft.
"""
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class DataSource(Base, TimestampMixin):
    __tablename__ = "data_sources"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=True, index=True)
    catalog_satellite_id = Column(String(36), ForeignKey("catalog_satellites.id", ondelete="CASCADE"), nullable=True, index=True)

    source_type = Column(String(50), nullable=False)  # celestrak, spacetrack, file_upload, operator_api
    config_json = Column(JSON, nullable=False, default=dict)  # Non-secret configuration
    enabled = Column(Boolean, nullable=False, default=True)

    last_successful_ingestion_at = Column(DateTime(timezone=True), nullable=True)
    last_attempt_at = Column(DateTime(timezone=True), nullable=True)
    health_status = Column(String(50), nullable=False, default="idle")  # healthy, degraded, error, idle
    error_message = Column(String(1000), nullable=True)

    spacecraft = relationship("Spacecraft", back_populates="data_sources")
    catalog_satellite = relationship("CatalogSatellite")

    def __repr__(self):
        return f"<DataSource id={self.id} type={self.source_type} health={self.health_status}>"
