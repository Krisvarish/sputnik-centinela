"""
Health and Readiness probes for Sputnik Centinela.
"""
import os
from typing import Any, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from centinela.config import settings
from centinela.database import get_db
from centinela.schemas.monitoring import HealthResponse, ReadinessResponse

health_router = APIRouter(tags=["Health & Probes"])


@health_router.get("/health", response_model=HealthResponse)
def health_check():
    """Liveness probe: verifies process is responding and data directory exists."""
    data_dir_path = str(settings.DATA_DIR)
    exists = os.path.isdir(data_dir_path)

    return HealthResponse(
        ok=True,
        service="Sputnik Centinela",
        version=settings.APP_VERSION,
        data_dir=data_dir_path,
        data_dir_exists=exists,
    )


@health_router.get("/ready", response_model=ReadinessResponse)
def readiness_check(db: Session = Depends(get_db)):
    """Readiness probe: validates database connectivity, storage, and models."""
    checks: Dict[str, Any] = {}

    # 1. Database check
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
        checks["database"] = "ok"
    except Exception as ex:
        checks["database"] = f"error: {str(ex)}"

    # 2. Storage check
    storage_ok = False
    try:
        settings.STORAGE_LOCAL_DIR.mkdir(parents=True, exist_ok=True)
        test_file = settings.STORAGE_LOCAL_DIR / ".probe"
        test_file.touch()
        test_file.unlink()
        storage_ok = True
        checks["storage"] = "ok"
    except Exception as ex:
        checks["storage"] = f"error: {str(ex)}"

    # 3. Scientific Models check
    models_ok = False
    try:
        from centinela.forecasting.engine import get_forecaster
        fc = get_forecaster()
        models_ok = fc is not None
        checks["forecaster"] = "ready"
    except Exception as ex:
        checks["forecaster"] = f"warning: {str(ex)}"
        # Still considered ready if physics baselines can compute
        models_ok = True

    all_ready = db_ok and storage_ok and models_ok
    if not all_ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=ReadinessResponse(
                ok=False,
                service="Sputnik Centinela",
                database_connected=db_ok,
                storage_ready=storage_ok,
                models_ready=models_ok,
                checks=checks,
            ).model_dump(),
        )

    return ReadinessResponse(
        ok=True,
        service="Sputnik Centinela",
        database_connected=db_ok,
        storage_ready=storage_ok,
        models_ready=models_ok,
        checks=checks,
    )
