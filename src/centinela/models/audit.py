"""
AuditRecord entity recording security and lifecycle operations.
"""
from sqlalchemy import Column, String, ForeignKey, JSON, Index
from sqlalchemy.orm import relationship
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class AuditRecord(Base, TimestampMixin):
    __tablename__ = "audit_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    org_id = Column(String(36), ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id = Column(String(36), ForeignKey("user_profiles.id", ondelete="SET NULL"), nullable=True, index=True)

    action = Column(String(100), nullable=False, index=True)
    resource_type = Column(String(50), nullable=False, index=True)
    resource_id = Column(String(100), nullable=False, index=True)
    details_json = Column(JSON, nullable=False, default=dict)
    ip_address = Column(String(45), nullable=True)

    organization = relationship("Organization")
    user = relationship("UserProfile")

    __table_args__ = (
        Index("ix_audit_org_action", "org_id", "action"),
    )

    def __repr__(self):
        return f"<AuditRecord id={self.id} action={self.action} resource={self.resource_type}:{self.resource_id}>"
