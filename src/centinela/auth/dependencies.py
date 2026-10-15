"""
FastAPI authentication & authorization dependencies.
Enforces multi-tenant isolation, role checks, and token verification.
"""
from typing import Optional, List
from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.models.organization import Organization, OrgMembership
from centinela.models.spacecraft import Spacecraft
from centinela.models.data_import import DataImport
from centinela.auth.jwt import verify_supabase_jwt, TokenVerificationError

security_bearer = HTTPBearer(auto_error=False)

ROLE_HIERARCHY = {
    "viewer": 1,
    "operator": 2,
    "owner": 3,
}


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

    user_id = claims["sub"]
    email = claims.get("email")

    user = db.query(UserProfile).filter(UserProfile.id == user_id).first()
    if not user:
        # Create user profile record for newly authenticated Supabase user
        user = UserProfile(
            id=user_id,
            email=email,
            display_name=email.split("@")[0] if email else f"User {user_id[:8]}",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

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
        user_id = claims["sub"]
        user = db.query(UserProfile).filter(UserProfile.id == user_id).first()
        return user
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
