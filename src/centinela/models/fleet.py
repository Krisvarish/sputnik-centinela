"""
FleetItem entity representing tracked spacecraft and watchlists.
"""
from sqlalchemy import Column, String, ForeignKey, UniqueConstraint, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class FleetItem(Base, TimestampMixin):
    __tablename__ = "fleet_items"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=True, index=True)
    org_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True, index=True)

    catalog_satellite_id = Column(String(36), ForeignKey("catalog_satellites.id", ondelete="CASCADE"), nullable=True, index=True)
    spacecraft_id = Column(String(36), ForeignKey("spacecraft.id", ondelete="CASCADE"), nullable=True, index=True)

    notes = Column(String(500), nullable=True)

    user = relationship("UserProfile")
    organization = relationship("Organization")
    catalog_satellite = relationship("CatalogSatellite")
    spacecraft = relationship("Spacecraft")

    __table_args__ = (
        UniqueConstraint("org_id", "catalog_satellite_id", name="uq_fleet_org_catalog_sat"),
        UniqueConstraint("org_id", "spacecraft_id", name="uq_fleet_org_spacecraft"),
        UniqueConstraint("user_id", "catalog_satellite_id", name="uq_fleet_user_catalog_sat"),
        UniqueConstraint("user_id", "spacecraft_id", name="uq_fleet_user_spacecraft"),
        Index("ix_fleet_items_org_user", "org_id", "user_id"),
    )

    def __repr__(self):
        return f"<FleetItem id={self.id} org={self.org_id} cat_sat={self.catalog_satellite_id} sc={self.spacecraft_id}>"
