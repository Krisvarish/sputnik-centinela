"""
Private Spacecraft endpoints under /api/v1/spacecraft.
Handles registration, updates, deletion, and historical orbital file uploads.
"""
from typing import Any, Dict, List, Optional
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from sqlalchemy.orm import Session

from centinela.config import settings
from centinela.database import get_db
from centinela.models.user import UserProfile
from centinela.models.organization import OrgMembership
from centinela.models.spacecraft import Spacecraft
from centinela.models.data_import import DataImport
from centinela.auth.dependencies import (
    get_current_user,
    verify_org_role,
    require_spacecraft_access,
)
from centinela.schemas.spacecraft import (
    SpacecraftRegisterRequest,
    SpacecraftUpdateRequest,
    SpacecraftResponse,
    SpacecraftDetailResponse,
)
from centinela.schemas.import_job import DataImportResponse
from centinela.services.spacecraft_service import spacecraft_service
from centinela.services.storage_service import storage_service
from centinela.services.audit_service import audit_service
from centinela.workers.queue import job_queue

router = APIRouter(prefix="/spacecraft", tags=["Spacecraft"])


@router.post("", response_model=SpacecraftResponse, status_code=status.HTTP_201_CREATED)
def register_spacecraft(
    req: SpacecraftRegisterRequest,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Register a customer spacecraft.
    Caller must have at least 'operator' role in the owning organization.
    """
    verify_org_role(req.org_id, current_user.id, "operator", db)
    sc = spacecraft_service.register_spacecraft(db, req, current_user.id)

    audit_service.log(
        db,
        action="spacecraft.register",
        resource_type="spacecraft",
        resource_id=sc.id,
        org_id=sc.org_id,
        user_id=current_user.id,
        details={"name": sc.name, "custom_id": sc.custom_id},
    )
    return sc


@router.get("", response_model=List[SpacecraftResponse])
def list_spacecraft(
    org_id: Optional[str] = None,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List spacecraft across caller's authorized organizations."""
    user_memberships = (
        db.query(OrgMembership)
        .filter(OrgMembership.user_id == current_user.id, OrgMembership.status == "active")
        .all()
    )
    user_org_ids = [m.org_id for m in user_memberships]

    if org_id:
        if org_id not in user_org_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized for this organization",
            )
        return spacecraft_service.list_spacecraft_for_org(db, org_id)

    return db.query(Spacecraft).filter(Spacecraft.org_id.in_(user_org_ids)).all()


@router.get("/{id}", response_model=SpacecraftDetailResponse)
def get_spacecraft(
    id: str,
    sc: Spacecraft = Depends(require_spacecraft_access),
    db: Session = Depends(get_db),
):
    """Retrieve detailed private spacecraft dossier."""
    return spacecraft_service.get_spacecraft_detail(db, sc)


@router.patch("/{id}", response_model=SpacecraftResponse)
def update_spacecraft(
    id: str,
    req: SpacecraftUpdateRequest,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update private spacecraft configuration. Requires operator role."""
    sc = require_spacecraft_access(id, min_role="operator", current_user=current_user, db=db)
    updated = spacecraft_service.update_spacecraft(db, sc, req)

    audit_service.log(
        db,
        action="spacecraft.update",
        resource_type="spacecraft",
        resource_id=sc.id,
        org_id=sc.org_id,
        user_id=current_user.id,
    )
    return updated


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_spacecraft(
    id: str,
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a private spacecraft. Requires owner role."""
    sc = require_spacecraft_access(id, min_role="owner", current_user=current_user, db=db)
    spacecraft_service.delete_spacecraft(db, sc)

    audit_service.log(
        db,
        action="spacecraft.delete",
        resource_type="spacecraft",
        resource_id=id,
        org_id=sc.org_id,
        user_id=current_user.id,
    )
    return None


@router.post("/{id}/imports", response_model=DataImportResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_spacecraft_historical_data(
    id: str,
    file: UploadFile = File(...),
    declared_format: str = Form("auto"),
    current_user: UserProfile = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Upload historical orbital file (TLE series or CSV ephemeris).
    Validates payload size, saves to private Supabase storage, records import,
    and enqueues background processing job.
    """
    sc = require_spacecraft_access(id, min_role="operator", current_user=current_user, db=db)

    if not settings.WORKER_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Background worker processing is disabled on this tier. Orbital data imports cannot be queued.",
        )

    # 1. Read file bytes with limit check
    content = await file.read()
    file_size = len(content)

    if file_size == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if file_size > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum upload limit of {settings.MAX_UPLOAD_SIZE_BYTES // (1024*1024)} MB",
        )

    # 2. Upload to private storage
    storage_key = storage_service.generate_storage_key(sc.org_id, sc.id, file.filename or "upload.txt")
    storage_service.upload_file_bytes(storage_key, content, content_type=file.content_type or "text/plain")

    # 3. Create DataImport record
    data_import = DataImport(
        org_id=sc.org_id,
        spacecraft_id=sc.id,
        storage_key=storage_key,
        original_filename=file.filename or "upload.txt",
        file_size_bytes=file_size,
        declared_format=declared_format,
        status="pending",
    )
    db.add(data_import)
    db.commit()
    db.refresh(data_import)

    # 4. Enqueue durable background processing job
    job = job_queue.enqueue(
        db,
        job_type="import_validation",
        payload={"import_id": data_import.id},
        org_id=sc.org_id,
        spacecraft_id=sc.id,
        import_id=data_import.id,
        priority=5,
    )

    data_import.job_id = job.id
    db.commit()

    audit_service.log(
        db,
        action="spacecraft.upload",
        resource_type="data_import",
        resource_id=data_import.id,
        org_id=sc.org_id,
        user_id=current_user.id,
        details={"filename": data_import.original_filename, "size": file_size},
    )

    return data_import
