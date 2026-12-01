"""
Organization & Membership API routes under /api/v1/organizations.
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
import re

from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.models.organization import Organization, OrgMembership
from centinela.auth.dependencies import get_current_user, RequireOrgRole
from centinela.schemas.organization import (
    OrgCreateRequest,
    OrgResponse,
    MemberAddRequest,
    OrgMembershipResponse,
)
from centinela.services.audit_service import audit_service

router = APIRouter(prefix="/organizations", tags=["Organizations"])


def slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    return re.sub(r"[-\s]+", "-", text)


@router.post("", response_model=OrgResponse, status_code=status.HTTP_201_CREATED)
def create_organization(
    req: OrgCreateRequest,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new customer organisation and set caller as owner."""
    slug = req.slug or slugify(req.name)
    existing = db.query(Organization).filter(Organization.slug == slug).first()
    if existing:
        slug = f"{slug}-{current_user.id[:6]}"

    org = Organization(
        name=req.name.strip(),
        slug=slug,
        created_by=current_user.id,
    )
    db.add(org)
    db.commit()
    db.refresh(org)

    # Assign caller as 'owner'
    membership = OrgMembership(
        org_id=org.id,
        user_id=current_user.id,
        role="owner",
        status="active",
    )
    db.add(membership)
    db.commit()

    audit_service.log(
        db,
        action="organization.create",
        resource_type="organization",
        resource_id=org.id,
        org_id=org.id,
        user_id=current_user.id,
        details={"name": org.name, "slug": org.slug},
    )

    return org


@router.get("", response_model=List[OrgResponse])
def list_organizations(
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List organizations the authenticated user belongs to."""
    memberships = (
        db.query(OrgMembership)
        .filter(OrgMembership.user_id == current_user.id, OrgMembership.status == "active")
        .all()
    )
    org_ids = [m.org_id for m in memberships]
    orgs = db.query(Organization).filter(Organization.id.in_(org_ids)).all()
    return orgs


@router.get("/{id}", response_model=OrgResponse)
def get_organization(
    id: str,
    membership: OrgMembership = Depends(RequireOrgRole("viewer")),
    db: Session = Depends(get_db),
):
    """Retrieve details for an authorized organization."""
    org = db.query(Organization).filter(Organization.id == id).first()
    if not org:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found")
    return org


@router.get("/{id}/members", response_model=List[OrgMembershipResponse])
def list_organization_members(
    id: str,
    membership: OrgMembership = Depends(RequireOrgRole("viewer")),
    db: Session = Depends(get_db),
):
    """List all members and their roles in the organization."""
    members = db.query(OrgMembership).filter(OrgMembership.org_id == id).all()
    return members


@router.post("/{id}/members", response_model=OrgMembershipResponse, status_code=status.HTTP_201_CREATED)
def add_organization_member(
    id: str,
    req: MemberAddRequest,
    current_user: UserProfile = Depends(get_current_user),
    owner_membership: OrgMembership = Depends(RequireOrgRole("owner")),
    db: Session = Depends(get_db),
):
    """Add a member to an organization. Only owners can add/manage members."""
    # Find user by user_id or email
    target_user = None
    if req.user_id:
        target_user = db.query(UserProfile).filter(UserProfile.id == req.user_id).first()
    elif req.email:
        email_norm = req.email.strip().lower()
        target_user = (
            db.query(UserProfile)
            .filter(func.lower(UserProfile.email) == email_norm)
            .first()
        )
        if not target_user:
            # Provision an unclaimed invite placeholder reconciled when the user signs in via Supabase
            target_user = UserProfile(
                email=email_norm,
                display_name=email_norm.split("@")[0],
                preferences={"invited_placeholder": True},
            )
            db.add(target_user)
            db.commit()
            db.refresh(target_user)

    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Must specify valid user_id or email",
        )

    # Check if already a member
    existing = (
        db.query(OrgMembership)
        .filter(OrgMembership.org_id == id, OrgMembership.user_id == target_user.id)
        .first()
    )
    if existing:
        existing.role = req.role
        existing.status = "active"
        db.commit()
        db.refresh(existing)
        return existing

    new_mem = OrgMembership(
        org_id=id,
        user_id=target_user.id,
        role=req.role,
        status="active",
    )
    db.add(new_mem)
    db.commit()
    db.refresh(new_mem)

    audit_service.log(
        db,
        action="member.add",
        resource_type="org_membership",
        resource_id=new_mem.id,
        org_id=id,
        user_id=current_user.id,
        details={"target_user_id": target_user.id, "role": req.role},
    )

    return new_mem
