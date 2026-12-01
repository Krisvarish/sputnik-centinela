"""
FastAPI authentication & authorization dependencies.
Enforces multi-tenant isolation, role checks, and token verification.
"""
from typing import Optional, Dict, Any
from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.models.organization import Organization, OrgMembership
from centinela.models.spacecraft import Spacecraft
from centinela.models.data_import import DataImport
from centinela.models.fleet import FleetItem
from centinela.models.audit import AuditRecord
from centinela.auth.jwt import verify_supabase_jwt, TokenVerificationError

security_bearer = HTTPBearer(auto_error=False)

ROLE_HIERARCHY = {
    "viewer": 1,
    "operator": 2,
    "owner": 3,
}


def _resolve_user_from_claims(
    claims: Dict[str, Any],
    db: Session,
    create_if_missing: bool = True,
) -> Optional[UserProfile]:
    """
    Resolve a UserProfile from verified JWT claims.
    If the email was previously pre-provisioned as an invited placeholder,
    atomically migrate its memberships/records to the real Supabase `sub` ID.
    """
    user_id = claims["sub"]
    user = db.query(UserProfile).filter(UserProfile.id == user_id).first()
    if user:
        return user

    raw_email = claims.get("email")
    email_norm = raw_email.strip().lower() if isinstance(raw_email, str) and raw_email.strip() else None
    email_verified = claims.get("email_verified", True)

    if email_norm and email_verified is True:
        existing_by_email = (
            db.query(UserProfile)
            .filter(func.lower(UserProfile.email) == email_norm)
            .first()
        )
        if existing_by_email:
            prefs = existing_by_email.preferences or {}
            if prefs.get("invited_placeholder") is True:
                old_id = existing_by_email.id
                clean_prefs = {k: v for k, v in prefs.items() if k != "invited_placeholder"}
                display_name = existing_by_email.display_name or email_norm.split("@")[0]

                # Free the unique email constraint before inserting the real sub-backed profile
                existing_by_email.email = None
                db.flush()

                migrated_user = UserProfile(
                    id=user_id,
                    email=email_norm,
                    display_name=display_name,
                    avatar_url=existing_by_email.avatar_url,
                    preferences=clean_prefs,
                )
                db.add(migrated_user)
                db.flush()

                db.query(OrgMembership).filter(OrgMembership.user_id == old_id).update(
                    {"user_id": user_id}, synchronize_session=False
                )
                db.query(FleetItem).filter(FleetItem.user_id == old_id).update(
                    {"user_id": user_id}, synchronize_session=False
                )
                db.query(Organization).filter(Organization.created_by == old_id).update(
                    {"created_by": user_id}, synchronize_session=False
                )
                db.query(AuditRecord).filter(AuditRecord.user_id == old_id).update(
                    {"user_id": user_id}, synchronize_session=False
                )

                db.delete(existing_by_email)
                db.commit()
                db.refresh(migrated_user)
                return migrated_user

            if create_if_missing:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Account email is already registered to another user ID",
                )
            return None

    if not create_if_missing:
        return None

    user = UserProfile(
        id=user_id,
        email=email_norm,
        display_name=email_norm.split("@")[0] if email_norm else f"User {user_id[:8]}",
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
        return user
    except IntegrityError:
        db.rollback()
        existing = db.query(UserProfile).filter(UserProfile.id == user_id).first()
        if existing:
            return existing
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User profile provisioning conflict",
        )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_bearer),
    db: Session = Depends(get_db),
) -> UserProfile:
    """
    Authenticate the user via bearer JWT token.
    Raises 401 if missing, invalid, or expired.
    Ensures user profile exists in database.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required: missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        claims = verify_supabase_jwt(credentials.credentials)
    except TokenVerificationError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Authentication failed: {str(e)}",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = _resolve_user_from_claims(claims, db, create_if_missing=True)
    assert user is not None
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security_bearer),
    db: Session = Depends(get_db),
) -> Optional[UserProfile]:
    """
    Returns authenticated user if valid token provided; returns None otherwise.
    Used for public endpoints that offer enhanced features when authenticated.
    """
    if not credentials or not credentials.credentials:
        return None
    try:
        claims = verify_supabase_jwt(credentials.credentials)
        return _resolve_user_from_claims(claims, db, create_if_missing=False)
    except Exception:
        return None


def verify_org_role(
    org_id: str,
    user_id: str,
    required_min_role: str,
    db: Session
) -> OrgMembership:
    """Verify that a user is an active member of an organization with sufficient role."""
    membership = (
        db.query(OrgMembership)
        .filter(
            OrgMembership.org_id == org_id,
            OrgMembership.user_id == user_id,
            OrgMembership.status == "active",
        )
        .first()
    )

    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: you are not an active member of this organization",
        )

    user_role_level = ROLE_HIERARCHY.get(membership.role.lower(), 0)
    required_role_level = ROLE_HIERARCHY.get(required_min_role.lower(), 0)

    if user_role_level < required_role_level:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access forbidden: role '{required_min_role}' required, you have '{membership.role}'",
        )

    return membership


class RequireOrgRole:
    """Dependency callable to enforce role requirements for an organization."""

    def __init__(self, min_role: str = "viewer"):
        self.min_role = min_role

    def __call__(
        self,
        id: Optional[str] = None,
        org_id: Optional[str] = None,
        current_user: UserProfile = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> OrgMembership:
        target_id = org_id or id
        if not target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing org_id")
        return verify_org_role(target_id, current_user.id, self.min_role, db)


def require_spacecraft_access(
    id: Optional[str] = None,
    spacecraft_id: Optional[str] = None,
    min_role: str = "viewer",
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Spacecraft:
    """
    Verify that the requested spacecraft belongs to an organization the user
    is authorised to access with at least `min_role`.
    Raises 404 (not 403) if spacecraft does not exist or belongs to another tenant.
    """
    target_id = id or spacecraft_id
    if not target_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing spacecraft id")

    sc = db.query(Spacecraft).filter(Spacecraft.id == target_id).first()
    if not sc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Spacecraft not found",
        )

    try:
        verify_org_role(sc.org_id, current_user.id, min_role, db)
    except HTTPException as e:
        if e.status_code == status.HTTP_403_FORBIDDEN and "not an active member" in e.detail:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Spacecraft not found",
            )
        raise
    return sc


def require_import_access(
    id: Optional[str] = None,
    import_id: Optional[str] = None,
    min_role: str = "viewer",
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DataImport:
    """
    Verify that the requested data import belongs to an organization the user
    is authorised to access with at least `min_role`.
    Raises 404 if data import does not exist or belongs to another tenant.
    """
    target_id = id or import_id
    if not target_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing import id")

    imp = db.query(DataImport).filter(DataImport.id == target_id).first()
    if not imp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Data import record not found",
        )

    try:
        verify_org_role(imp.org_id, current_user.id, min_role, db)
    except HTTPException as e:
        if e.status_code == status.HTTP_403_FORBIDDEN and "not an active member" in e.detail:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Data import record not found",
            )
        raise
    return imp
