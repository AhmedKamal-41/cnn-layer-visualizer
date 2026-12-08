"""Entry point for the public gateway or the volume-backed inference service."""

from app.core.config import settings

if settings.CONVLENS_WORKER_URL:
    from app.gateway import create_gateway

    app = create_gateway(settings.CONVLENS_WORKER_URL, settings.CORS_ORIGINS)
else:
    from app.local_app import app

__all__ = ["app"]
