"""
CatalogSatellite entity representing public catalog entries (e.g. from CelesTrak or Space-Track).
"""
from sqlalchemy import Column, String, Integer, Float, DateTime, JSON, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class CatalogSatellite(Base, TimestampMixin):
    __tablename__ = "catalog_satellites"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    norad_id = Column(Integer, nullable=False, unique=True, index=True)
    name = Column(String(255), nullable=False, index=True)
    intl_designator = Column(String(50), nullable=True, index=True)
    regime = Column(String(20), nullable=False, default="OTHER", index=True)  # LEO, MEO, GEO, OTHER
    status = Column(String(50), nullable=False, default="ok")  # ok, unsupported, decayed
    source = Column(String(50), nullable=False, default="celestrak")  # celestrak, spacetrack, manual
    source_updated_at = Column(DateTime(timezone=True), nullable=True)

    # Cached last known kinematics
    last_a_km = Column(Float, nullable=True)
    last_alt_km = Column(Float, nullable=True)
    last_inc_deg = Column(Float, nullable=True)
    last_ecc = Column(Float, nullable=True)
    n_events = Column(Integer, nullable=False, default=0)

    metadata_json = Column(JSON, nullable=False, default=dict)

    orbital_records = relationship(
        "OrbitalRecord",
        back_populates="catalog_satellite",
        cascade="all, delete-orphan",
        order_by="OrbitalRecord.record_timestamp"
    )
    forecast_runs = relationship(
        "ForecastRun",
        back_populates="catalog_satellite",
        cascade="all, delete-orphan",
        order_by="desc(ForecastRun.generated_at)"
    )
    anomaly_events = relationship(
        "AnomalyEvent",
        back_populates="catalog_satellite",
        cascade="all, delete-orphan",
        order_by="desc(AnomalyEvent.event_date)"
    )

    __table_args__ = (
        Index("ix_catalog_satellites_regime_events", "regime", "n_events"),
    )

    def __repr__(self):
        return f"<CatalogSatellite norad={self.norad_id} name={self.name} regime={self.regime}>"
