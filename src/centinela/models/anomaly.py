"""
AnomalyEvent entity representing detected orbital changes and maneuvers.
"""
from sqlalchemy import Column, String, Float, Boolean, ForeignKey, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class AnomalyEvent(Base, TimestampMixin):
    __tablename__ = "anomaly_events"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=True, index=True)
    catalog_satellite_id = Column(String(36), ForeignKey("catalog_satellites.id", ondelete="CASCADE"), nullable=True, index=True)

    event_date = Column(String(20), nullable=False, index=True)  # YYYY-MM-DD
    prev_obs_date = Column(String(20), nullable=False)
    kind = Column(String(50), nullable=False)  # orbit raise, orbit lowering, inclination change

    shift = Column(Float, nullable=False, default=0.0)
    delta_a_km = Column(Float, nullable=False, default=0.0)
    delta_inc_deg = Column(Float, nullable=False, default=0.0)
    dv_ms = Column(Float, nullable=False, default=0.0)  # non-negative scalar norm
    z_score = Column(Float, nullable=False, default=0.0)
    confirmed = Column(Boolean, nullable=False, default=True)
    note = Column(String(500), nullable=False, default="")

    detection_method = Column(String(50), nullable=False, default="causal_mad_v3")
    review_state = Column(String(50), nullable=False, default="unreviewed")  # unreviewed, reviewed, dismissed

    spacecraft = relationship("Spacecraft", back_populates="anomaly_events")
    catalog_satellite = relationship("CatalogSatellite", back_populates="anomaly_events")

    __table_args__ = (
        Index("ix_anomaly_events_spacecraft_date", "spacecraft_id", "event_date"),
        Index("ix_anomaly_events_catalog_date", "catalog_satellite_id", "event_date"),
    )

    def __repr__(self):
        return f"<AnomalyEvent id={self.id} kind={self.kind} date={self.event_date} dv={self.dv_ms:.2f}m/s>"
