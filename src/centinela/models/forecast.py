"""
ForecastRun and ForecastPoint entities representing scientific trajectory predictions.
"""
from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, ForeignKey, JSON, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid, utcnow


class ForecastRun(Base, TimestampMixin):
    __tablename__ = "forecast_runs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=True, index=True)
    catalog_satellite_id = Column(String(36), ForeignKey("catalog_satellites.id", ondelete="CASCADE"), nullable=True, index=True)

    model_name = Column(String(100), nullable=False, default="sputnik-centinela-v3")
    model_version = Column(String(50), nullable=False, default="3.0")
    status = Column(String(50), nullable=False, default="ok")  # ok, unsupported, stale
    origin_date = Column(String(20), nullable=False)  # ISO date string e.g. "2026-10-03"
    age_days = Column(Integer, nullable=False, default=0)
    stale = Column(Boolean, nullable=False, default=False)
    reason = Column(String(500), nullable=True)
    notes = Column(JSON, nullable=False, default=list)
    metadata_json = Column(JSON, nullable=False, default=dict)

    generated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    spacecraft = relationship("Spacecraft", back_populates="forecast_runs")
    catalog_satellite = relationship("CatalogSatellite", back_populates="forecast_runs")
    points = relationship("ForecastPoint", back_populates="forecast_run", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_forecast_runs_spacecraft_generated", "spacecraft_id", "generated_at"),
        Index("ix_forecast_runs_catalog_generated", "catalog_satellite_id", "generated_at"),
    )

    def __repr__(self):
        return f"<ForecastRun id={self.id} status={self.status} origin={self.origin_date}>"


class ForecastPoint(Base, TimestampMixin):
    __tablename__ = "forecast_points"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    forecast_run_id = Column(String(36), ForeignKey("forecast_runs.id", ondelete="CASCADE"), nullable=False, index=True)

    target_variable = Column(String(20), nullable=False)  # a_km, inc_deg
    horizon_days = Column(Integer, nullable=False)  # 1, 7, 14, 30
    point_estimate = Column(Float, nullable=False)
    baseline_estimate = Column(Float, nullable=False)
    baseline_name = Column(String(50), nullable=False, default="persist")
    ml_correction = Column(Float, nullable=False, default=0.0)
    ml_used = Column(Boolean, nullable=False, default=False)
    interval_lo = Column(Float, nullable=True)
    interval_hi = Column(Float, nullable=True)
    confidence_level = Column(Float, nullable=False, default=0.90)

    forecast_run = relationship("ForecastRun", back_populates="points")

    __table_args__ = (
        Index("ix_forecast_points_run_target_h", "forecast_run_id", "target_variable", "horizon_days"),
    )

    def __repr__(self):
        return f"<ForecastPoint run={self.forecast_run_id} target={self.target_variable} h={self.horizon_days} pt={self.point_estimate}>"
