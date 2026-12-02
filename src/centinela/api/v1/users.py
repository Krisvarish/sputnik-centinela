"""
Authenticated user profile routes under /api/v1/users.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from centinela.auth.dependencies import get_current_user
from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.schemas.auth import UserProfileResponse, UserProfileUpdate
from centinela.services.audit_service import audit_service

router = APIRouter(prefix="/users", tags=["Users"])

MAX_USERNAME_LENGTH = 80


@router.get("/me", response_model=UserProfileResponse)
def get_my_profile(
    current_user: UserProfile = Depends(get_current_user),
):
    """Retrieve the authenticated user's profile."""
    return current_user


@router.patch("/me", response_model=UserProfileResponse)
def update_my_profile(
    req: UserProfileUpdate,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the authenticated user's display name (username), avatar, or preferences."""
    changed_fields = []

    if req.display_name is not None:
        cleaned_name = req.display_name.strip()
        if not cleaned_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username cannot be empty.",
            )
        if len(cleaned_name) > MAX_USERNAME_LENGTH:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username must be {MAX_USERNAME_LENGTH} characters or fewer.",
            )
        current_user.display_name = cleaned_name
        changed_fields.append("display_name")

    if req.avatar_url is not None:
        current_user.avatar_url = req.avatar_url.strip() or None
        changed_fields.append("avatar_url")

    if req.preferences is not None:
        merged_prefs = dict(current_user.preferences or {})
        merged_prefs.update(req.preferences)
        current_user.preferences = merged_prefs
        changed_fields.append("preferences")

    if changed_fields:
        db.commit()
        db.refresh(current_user)
        audit_service.log(
            db,
            action="user.profile_update",
            resource_type="user_profile",
            resource_id=current_user.id,
            user_id=current_user.id,
            details={"fields": changed_fields},
        )

    return current_user
