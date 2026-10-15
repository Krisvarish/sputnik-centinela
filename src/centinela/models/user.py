"""
UserProfile entity linked to Supabase Auth identity.
"""
from sqlalchemy import Column, String, JSON
from centinela.database import Base
from centinela.models.base import TimestampMixin, generate_uuid


class UserProfile(Base, TimestampMixin):
    __tablename__ = "user_profiles"

    # id matches Supabase Auth user ID (UUID string)
    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), nullable=True, unique=True, index=True)
    display_name = Column(String(255), nullable=False, default="")
    avatar_url = Column(String(512), nullable=True)
    preferences = Column(JSON, nullable=False, default=dict)

    def __repr__(self):
        return f"<UserProfile id={self.id} email={self.email} name={self.display_name}>"
