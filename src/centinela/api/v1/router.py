"""
Main router aggregating all /api/v1 endpoints.
"""
from fastapi import APIRouter

from centinela.api.v1.catalog import router as catalog_router
from centinela.api.v1.satellites import router as satellites_router
from centinela.api.v1.organizations import router as orgs_router
from centinela.api.v1.spacecraft import router as spacecraft_router
from centinela.api.v1.imports import router as imports_router
from centinela.api.v1.fleet import router as fleet_router
from centinela.api.v1.events import router as events_router
from centinela.api.v1.monitoring import router as monitoring_router
from centinela.api.v1.storage import router as storage_router
from centinela.api.v1.config import router as config_router
from centinela.api.v1.users import router as users_router

api_v1_router = APIRouter(prefix="/api/v1")

api_v1_router.include_router(catalog_router)
api_v1_router.include_router(satellites_router)
api_v1_router.include_router(orgs_router)
api_v1_router.include_router(spacecraft_router)
api_v1_router.include_router(imports_router)
api_v1_router.include_router(fleet_router)
api_v1_router.include_router(events_router)
api_v1_router.include_router(monitoring_router)
api_v1_router.include_router(storage_router)
api_v1_router.include_router(config_router)
api_v1_router.include_router(users_router)
