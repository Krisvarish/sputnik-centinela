"""
FastAPI application factory for Sputnik Centinela.
Combines versioned REST API /api/v1, legacy compatibility /api, health probes, and static frontend.
"""
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from centinela.config import settings
from centinela.monitoring.logging import configure_logging, RequestLoggingMiddleware
from centinela.monitoring.health import health_router
from centinela.api.v1.router import api_v1_router
from centinela.api.legacy import legacy_router
from centinela.database import Base, engine, SessionLocal
from centinela.services.catalog_service import catalog_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure tables are created
    Base.metadata.create_all(bind=engine)
    # Seed initial public catalog if database is empty
    db = SessionLocal()
    try:
        catalog_service.seed_from_static_files(db)
    except Exception:
        pass
    finally:
        db.close()
    yield
    # Shutdown logic if any


def create_app() -> FastAPI:
    configure_logging()
    Base.metadata.create_all(bind=engine)

    app = FastAPI(
        title="Sputnik Centinela",
        description="Orbital Surveillance, Trajectory Forecasting & Maneuver Intelligence Platform",
        version=settings.APP_VERSION,
        lifespan=lifespan,
    )

    # CORS Middleware: allow_credentials only when explicit origins are specified
    is_wildcard_cors = settings.CORS_ORIGINS == ["*"]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=not is_wildcard_cors,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Request logging & correlation middleware
    app.add_middleware(RequestLoggingMiddleware)

    # Mount routers
    app.include_router(health_router)
    app.include_router(api_v1_router)
    app.include_router(legacy_router)

    # Mount static assets
    static_dir = settings.REPO_ROOT / "deploy" / "static"
    if static_dir.exists():
        app.mount("/static", StaticFiles(directory=str(static_dir)), name="static")

    # Serve existing frontend without visual changes
    @app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
    def home():
        index_path = static_dir / "index.html"
        if index_path.exists():
            return FileResponse(str(index_path))
        return {"service": "Sputnik Centinela", "version": settings.APP_VERSION, "status": "online"}

    # Clean-URL SPA fallback for BrowserRouter routes (never mask /api or /static 404s)
    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def spa_fallback(full_path: str):
        if full_path == "api" or full_path.startswith("api/") or full_path == "static" or full_path.startswith("static/"):
            raise HTTPException(status_code=404, detail="Not Found")
        index_path = static_dir / "index.html"
        if index_path.exists():
            return FileResponse(str(index_path))
        return {"service": "Sputnik Centinela", "version": settings.APP_VERSION, "status": "online"}

    return app


app = create_app()
