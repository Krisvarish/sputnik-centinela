"""
Pydantic schemas for Organizations and Memberships.
"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field
from centinela.schemas.auth import UserProfileResponse


class OrgCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    slug: Optional[str] = Field(None, min_length=2, max_length=100)


class OrgUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=255)
    status: Optional[str] = None


class OrgResponse(BaseModel):
    id: str
    name: str
    slug: str
    status: str
    created_by: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MemberAddRequest(BaseModel):
    user_id: Optional[str] = None
    email: Optional[str] = None
    role: str = Field(default="operator", pattern="^(owner|operator|viewer)$")


class MemberUpdateRequest(BaseModel):
    role: Optional[str] = Field(None, pattern="^(owner|operator|viewer)$")
    status: Optional[str] = None


class OrgMembershipResponse(BaseModel):
    id: str
    org_id: str
    user_id: str
    role: str
    status: str
    created_at: datetime
    updated_at: datetime
    user: Optional[UserProfileResponse] = None

    model_config = ConfigDict(from_attributes=True)
