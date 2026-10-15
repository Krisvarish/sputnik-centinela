"""
Organization and Organization Membership entities for multi-tenancy.
"""
from sqlalchemy import Column, String, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class Organization(Base, TimestampMixin):
    __tablename__ = "organizations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(255), nullable=False)
    slug = Column(String(100), nullable=False, unique=True, index=True)
    status = Column(String(50), nullable=False, default="active")  # active, suspended, archived
    created_by = Column(String(36), ForeignKey("user_profiles.id", ondelete="SET NULL"), nullable=True)

    creator = relationship("UserProfile", foreign_keys=[created_by])
    memberships = relationship("OrgMembership", back_populates="organization", cascade="all, delete-orphan")
    spacecraft = relationship("Spacecraft", back_populates="organization", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Organization id={self.id} slug={self.slug} name={self.name}>"


class OrgMembership(Base, TimestampMixin):
    __tablename__ = "org_memberships"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    org_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(50), nullable=False, default="operator")  # owner, operator, viewer
    status = Column(String(50), nullable=False, default="active")  # active, invited, suspended

    __table_args__ = (
        UniqueConstraint("org_id", "user_id", name="uq_org_membership_user"),
    )

    organization = relationship("Organization", back_populates="memberships")
    user = relationship("UserProfile")

    def __repr__(self):
        return f"<OrgMembership org={self.org_id} user={self.user_id} role={self.role}>"
