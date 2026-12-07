"""FastAPI application entry point."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import ALLOWED_ORIGINS, DISCLAIMER, PROJECT_ROOT
from .jobs.manager import manager
from .models.service import model_service
from .routers import jobs, meta

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("alzheimers")


@asynccontextmanager
async def lifespan(app: FastAPI):
    loaded = manager.load_existing()
    if loaded:
        logger.info("Reloaded %s existing job(s)", loaded)
    manager.start_cleanup()
    try:
        import time

        started = time.perf_counter()
        model_service.warmup()
        logger.info("Model warmed up in %.1fs", time.perf_counter() - started)
    except Exception as exc:  # keep the API up; /api/health reports degraded
        logger.warning("Model warmup failed: %s", exc)
    yield
    manager.stop_cleanup()


app = FastAPI(
    title="Alzheimer's MRI Research Screening API",
    description=(
        "Research and decision-support prototype for AD vs CN MRI slice "
        "classification with Grad-CAM++, LIME, occlusion, and optional SHAP."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

app.include_router(jobs.router, prefix="/api")
app.include_router(meta.router, prefix="/api")


@app.get("/api")
async def api_root():
    return {
        "name": "Alzheimer's MRI Research Screening API",
        "version": app.version,
        "docs": "/docs",
        "disclaimer": DISCLAIMER,
    }


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "internal_error",
                "message": "The server could not complete this request.",
            }
        },
    )


FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not found"})
        dist_root = FRONTEND_DIST.resolve()
        requested = (FRONTEND_DIST / full_path).resolve()
        if dist_root in requested.parents and requested.is_file():
            return FileResponse(requested)
        return FileResponse(FRONTEND_DIST / "index.html")
else:

    @app.get("/")
    async def root():
        return {
            "message": (
                "API is running. The frontend build was not found; run "
                "'npm install && npm run build' in frontend, or use 'npm run dev'."
            ),
            "health": "/api/health",
            "docs": "/docs",
            "disclaimer": DISCLAIMER,
        }
