"""
Secure private file download endpoint under /api/v1/storage.
"""
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.models.organization import OrgMembership
from centinela.auth.dependencies import get_current_user
from centinela.services.storage_service import storage_service

router = APIRouter(prefix="/storage", tags=["Storage"])


@router.get("/download")
def download_private_file(
    key: str = Query(..., description="Private storage key"),
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Secure backend-mediated download for customer-uploaded files.
    Enforces tenant access verification against the storage key prefix.
    """
    if ".." in key or "\\" in key or "%2e" in key.lower() or "\0" in key:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Forbidden traversal characters detected in storage key",
        )

    try:
        storage_service.validate_storage_key(key)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Key format: org_{org_id}/sc_{spacecraft_id}/{filename}
    parts = key.split("/")
    target_org_id = parts[0][4:]  # strip 'org_'

    # Verify user is an active member of this organization
    membership = (
        db.query(OrgMembership)
        .filter(
            OrgMembership.org_id == target_org_id,
            OrgMembership.user_id == current_user.id,
            OrgMembership.status == "active",
        )
        .first()
    )

    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: you do not belong to the organisation that owns this file",
        )

    try:
        data = storage_service.download_file_bytes(key)
        return Response(content=data, media_type="text/plain")
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Storage retrieval error: {str(e)}",
        )
