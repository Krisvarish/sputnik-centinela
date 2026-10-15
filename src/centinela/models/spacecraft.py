"""
Spacecraft entity representing private customer-owned spacecraft.
Enforces tenant isolation through organisation ownership.
"""
from sqlalchemy import Column, String, Integer, Float, Boolean, ForeignKey, JSON, UniqueConstraint, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class Spacecraft(Base, TimestampMixin):
    __tablename__ = "spacecraft"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    org_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    catalog_satellite_id = Column(String(36), ForeignKey("catalog_satellites.id", ondelete="SET NULL"), nullable=True, index=True)

    name = Column(String(255), nullable=False)
    custom_id = Column(String(100), nullable=False, index=True)  # customer callsign or assigned id
    intl_designator = Column(String(50), nullable=True)
    norad_id = Column(Integer, nullable=True, index=True)
    operator = Column(String(255), nullable=True)
    regime = Column(String(20), nullable=False, default="OTHER")  # LEO, MEO, GEO, OTHER
    status = Column(String(50), nullable=False, default="active")  # active, monitoring, unsupported, archived
    visibility = Column(String(50), nullable=False, default="private")  # private, org_shared
    monitoring_enabled = Column(Boolean, nullable=False, default=True)

    # Cached last known kinematics
    last_a_km = Column(Float, nullable=True)
    last_alt_km = Column(Float, nullable=True)
    last_inc_deg = Column(Float, nullable=True)
    last_ecc = Column(Float, nullable=True)
    last_obs_date = Column(String(50), nullable=True)

    config_json = Column(JSON, nullable=False, default=dict)
    mission_metadata = Column(JSON, nullable=False, default=dict)

    __table_args__ = (
        UniqueConstraint("org_id", "custom_id", name="uq_spacecraft_org_custom_id"),
        Index("ix_spacecraft_org_status", "org_id", "status"),
    )

    organization = relationship("Organization", back_populates="spacecraft")
    catalog_satellite = relationship("CatalogSatellite")
    data_sources = relationship("DataSource", back_populates="spacecraft", cascade="all, delete-orphan")
    imports = relationship("DataImport", back_populates="spacecraft", cascade="all, delete-orphan")
    orbital_records = relationship(
        "OrbitalRecord",
        back_populates="spacecraft",
        cascade="all, delete-orphan",
        order_by="OrbitalRecord.record_timestamp"
    )
    forecast_runs = relationship(
        "ForecastRun",
        back_populates="spacecraft",
        cascade="all, delete-orphan",
        order_by="desc(ForecastRun.generated_at)"
    )
    anomaly_events = relationship(
        "AnomalyEvent",
        back_populates="spacecraft",
        cascade="all, delete-orphan",
        order_by="desc(AnomalyEvent.event_date)"
    )
    monitoring_jobs = relationship("MonitoringJob", back_populates="spacecraft", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Spacecraft id={self.id} org={self.org_id} custom_id={self.custom_id} name={self.name}>"
