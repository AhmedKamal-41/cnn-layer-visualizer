"""FastAPI application entry point."""

import asyncio
import gc
import logging
import os
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1.routes import health_check as worker_health
from app.api.v1.routes import router as v1_router
from app.core.config import settings
from app.core.logging import setup_logging
from app.jobs.service import job_service
from app.jobs.store import DailyRunLimit
from app.models.loaders import load_model, remove_from_cache
from app.models.registry import get_all_model_ids

# Setup structured logging
setup_logging()
logger = logging.getLogger("app")

app = FastAPI(
    title="ConvLens API",
    description="Backend API for CNN visualization and analysis",
    version="1.0.0",
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(DailyRunLimit)
async def daily_limit_exceeded(request: Request, exc: DailyRunLimit):
    return JSONResponse(
        {"detail": str(exc)}, status_code=429,
        headers={"Retry-After": str(exc.retry_after), "Cache-Control": "no-store"},
    )


# Register API routers
app.include_router(v1_router, prefix="/api/v1", tags=["v1"])

# Mount static file server for storage directory
# Ensure storage directory exists
settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)


class JobArtifacts(StaticFiles):
    async def get_response(self, path, scope):
        if "channel-data" in Path(path).parts:
            raise HTTPException(status_code=404, detail="Analysis asset not found.")
        job_id = path.split("/", 1)[0]
        if not await asyncio.to_thread(job_service.store.has_assets, job_id):
            raise HTTPException(status_code=404, detail="Analysis asset not found or expired.")
        return await super().get_response(path, scope)


app.mount("/static", JobArtifacts(directory=str(settings.STORAGE_DIR)), name="static")


@app.get("/health")
async def health_check():
    """Health check endpoint for Railway health checks."""
    return await worker_health()


@app.on_event("startup")
async def startup_event():
    """Initialize application on startup."""
    logger.info("Starting ConvLens API")
    logger.info(f"Environment: {settings.BACKEND_ENV}")
    logger.info(f"Storage directory: {settings.STORAGE_DIR}")
    logger.info(f"CORS origins: {settings.CORS_ORIGINS}")

    # TORCH_HOME must be writable (Railway/Docker often cannot create /data)
    torch_home = settings.TORCH_HOME
    try:
        torch_home.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        fallback = Path(__file__).resolve().parent.parent / ".cache" / "torch"
        try:
            fallback.mkdir(parents=True, exist_ok=True)
        except OSError:
            logger.exception(
                "Could not create TORCH_HOME at %s (%s) or fallback %s",
                torch_home,
                exc,
                fallback,
            )
            raise
        logger.warning(
            "TORCH_HOME %s is not writable (%s); using %s",
            torch_home,
            exc,
            fallback,
        )
        torch_home = fallback
    os.environ["TORCH_HOME"] = str(torch_home)
    logger.info(f"PyTorch cache directory: {torch_home}")

    # Preload models if configured
    if settings.PRELOAD_MODELS:
        preload_start = time.time()
        model_ids_to_preload = []

        if settings.PRELOAD_MODELS.lower() == "all":
            model_ids_to_preload = get_all_model_ids()
            logger.info(f"Preloading all models: {len(model_ids_to_preload)} models")
        else:
            # Comma-separated list
            model_ids_to_preload = [mid.strip() for mid in settings.PRELOAD_MODELS.split(",") if mid.strip()]
            logger.info(f"Preloading specified models: {model_ids_to_preload}")

        strategy = settings.PRELOAD_STRATEGY
        logger.info(f"Preload strategy: {strategy}")

        for model_id in model_ids_to_preload:
            model_start = time.time()
            try:
                if strategy == "download_only":
                    # Load model to download weights, then free memory
                    model = load_model(model_id)
                    # Remove from cache immediately to free RAM
                    remove_from_cache(model_id)
                    del model
                    gc.collect()
                    model_time = (time.time() - model_start) * 1000
                    logger.info(f"Preloaded model weights: {model_id} ({model_time:.1f}ms)")
                elif strategy == "load_into_ram":
                    # Load and keep in cache (existing logic)
                    load_model(model_id)
                    model_time = (time.time() - model_start) * 1000
                    logger.info(f"Preloaded and cached model: {model_id} ({model_time:.1f}ms)")
            except Exception as e:
                logger.error(f"Failed to preload model {model_id}: {e}")

        total_time = (time.time() - preload_start) * 1000
        logger.info(f"Model preloading complete ({len(model_ids_to_preload)} models, {total_time:.1f}ms)")

    await job_service.start_worker()
    logger.info("Startup complete")


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on application shutdown."""
    logger.info("Shutting down ConvLens API")

    # Stop job worker
    await job_service.stop_worker()

    logger.info("Shutdown complete")
