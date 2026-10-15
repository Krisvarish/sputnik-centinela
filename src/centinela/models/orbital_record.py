"""
OrbitalRecord entity representing validated, normalised orbital state observations.
"""
from sqlalchemy import Column, String, Float, DateTime, ForeignKey, JSON, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class OrbitalRecord(Base, TimestampMixin):
    __tablename__ = "orbital_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=True, index=True)
    catalog_satellite_id = Column(String(36), ForeignKey("catalog_satellites.id", ondelete="CASCADE"), nullable=True, index=True)
    import_id = Column(String(36), ForeignKey("data_imports.id", ondelete="SET NULL"), nullable=True, index=True)

    record_timestamp = Column(DateTime(timezone=True), nullable=False, index=True)
    source_epoch = Column(String(50), nullable=True)
    source_type = Column(String(50), nullable=False, default="tle")  # tle, gp_history, csv
    provenance = Column(String(100), nullable=False, default="user_upload")  # celestrak, spacetrack, user_upload

    # Physical orbital elements (WGS-72 mean Brouwer / Kozai derived)
    a_km = Column(Float, nullable=False)
    alt_km = Column(Float, nullable=True)
    inc_deg = Column(Float, nullable=False)
    ecc = Column(Float, nullable=False)
    raan_deg = Column(Float, nullable=True)
    argp_deg = Column(Float, nullable=True)
    mean_anomaly_deg = Column(Float, nullable=True)
    mean_motion = Column(Float, nullable=True)
    bstar = Column(Float, nullable=True)
    ndot = Column(Float, nullable=True)
    ecx = Column(Float, nullable=True)  # ecc * cos(argp)
    ecy = Column(Float, nullable=True)  # ecc * sin(argp)

    reference_frame = Column(String(50), nullable=False, default="TEME/WGS-72")
    time_system = Column(String(20), nullable=False, default="UTC")
    quality_flags = Column(JSON, nullable=False, default=dict)
    raw_record = Column(String(500), nullable=True)

    spacecraft = relationship("Spacecraft", back_populates="orbital_records")
    catalog_satellite = relationship("CatalogSatellite", back_populates="orbital_records")
    data_import = relationship("DataImport", back_populates="orbital_records")

    __table_args__ = (
        Index("ix_orbital_records_spacecraft_time", "spacecraft_id", "record_timestamp"),
        Index("ix_orbital_records_catalog_time", "catalog_satellite_id", "record_timestamp"),
    )

    def __repr__(self):
        return f"<OrbitalRecord id={self.id} time={self.record_timestamp} a={self.a_km} inc={self.inc_deg}>"
