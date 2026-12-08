"""Public job service used by API routes and local callers."""

from app.jobs.durable import DurableJobService as JobService
from app.jobs.durable import job_service

__all__ = ["JobService", "job_service"]
