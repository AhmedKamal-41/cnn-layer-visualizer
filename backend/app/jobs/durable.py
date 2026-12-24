"""Execute the volume-backed queue independently of HTTP connections."""

import asyncio
import json
import logging
import os
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

from app.core.config import settings
from app.jobs.comparison import Comparison, ComparisonTask, measure_prediction
from app.jobs.models import JobRecord, JobStatus
from app.jobs.pipeline import run_inference
from app.jobs.store import JobStore
from app.models.layer_mapping import get_default_cam_layers
from app.models.loaders import load_model
from app.services.cache import cache_service

logger = logging.getLogger(__name__)


@contextmanager
def consumer_lock(path, stop):
    with path.open("a+b") as lock:
        while not stop.is_set():
            try:
                if os.name == "nt":
                    import msvcrt
                    lock.seek(0)
                    msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except (BlockingIOError, PermissionError):
                stop.wait(1)
        yield


class DurableJobService:
    def __init__(self, db_path=None, storage_dir=None, retention_hours=24):
        self.storage_dir = Path(storage_dir or settings.STORAGE_DIR).resolve()
        db_path = Path(db_path or settings.JOB_DB_PATH or self.storage_dir.with_name(self.storage_dir.name + "-state")
                       / "jobs.sqlite3").resolve()
        if db_path.is_relative_to(self.storage_dir):
            raise ValueError("JOB_DB_PATH must be outside the public artifact directory")
        self.store = JobStore(db_path, self.storage_dir, retention_hours * 3600)
        self._stop = threading.Event()
        self._ready = threading.Event()
        self._wake = threading.Event()
        self._worker = None
        self._model_lock = threading.Lock()

    async def create_job(self, model_id, image_bytes, top_k=3, cam_layers=None, *, client_ip="local"):
        layers = cam_layers if cam_layers is not None else get_default_cam_layers(model_id)
        key = cache_service.compute_cache_key(image_bytes, model_id, top_k, layers) if settings.CACHE_ENABLED else None
        record = JobRecord(job_id=str(uuid4()), model_id=model_id, status=JobStatus.QUEUED,
                           message="Waiting for the analysis worker.")
        job_id = await asyncio.to_thread(self.store.create, record, image_bytes, top_k, layers, key, client_ip)
        self._wake.set()
        return job_id

    async def get_job(self, job_id):
        return await asyncio.to_thread(self.store.get, job_id)

    def comparison_for(self, job, start, *, client_ip="local"):
        result = self.store.comparison(job, start, client_ip)
        if start:
            self._wake.set()
        return result

    def model_modules(self, model_id):
        with self._model_lock:
            return [name for name, _ in load_model(model_id).named_modules() if name]

    def run_one(self):
        task = self.store.claim()
        if task is None:
            return False
        kind, job_id = task
        work = self.store.work(job_id)
        record = (JobRecord if kind == "analysis" else Comparison).model_validate_json(work["record"])
        try:
            if kind == "analysis":
                top_k, layers = json.loads(work["params"])
                with self._model_lock:
                    record.result = run_inference(
                        job_id, record.model_id, work["image"], top_k, layers, self.storage_dir,
                        lambda stage, percent, message: self.store.report(job_id, stage, percent, message),
                        lambda takeaway: self.store.report_layer(job_id, work["attempts"], takeaway),
                    )
                record.stage = "complete"
                record.progress = 100
                record.message = "Analysis complete."
            else:
                task = ComparisonTask(self.storage_dir / work["source"] / "input.png", record)
                with self._model_lock:
                    record.target_score, record.top_prediction = measure_prediction(task)
            record.status = JobStatus.SUCCEEDED
        except Exception:
            logger.exception("Failed %s task %s", kind, job_id)
            if kind == "analysis":
                record = self.store.get(job_id)
                record.message = "Could not finish this analysis. Try another image or model."
            record.status = JobStatus.FAILED
        self.store.finish(job_id, record)
        return True

    def _consume(self):
        # The same persistent volume must have exactly one active recovery/processing
        # loop, including while an old process is winding down during deployment.
        lock_path = self.store.db_path.with_suffix(".lock")
        with consumer_lock(lock_path, self._stop):
            if self._stop.is_set():
                return
            self.store.recover()
            self._ready.set()
            logger.info("Background worker started (pid %s)", os.getpid())
            next_cleanup = 0
            while not self._stop.is_set():
                try:
                    if time.monotonic() >= next_cleanup:
                        self.store.cleanup()
                        next_cleanup = time.monotonic() + 60
                    self._wake.clear()
                    if not self.run_one():
                        self._wake.wait(1)
                except Exception:
                    # A transient disk/commit error may leave a claimed job in running.
                    self._ready.clear()
                    logger.exception("Queue processing interrupted; recovering outstanding work")
                    self._stop.wait(2)
                    self.store.recover()
                    self._ready.set()

    @property
    def healthy(self):
        return self._worker is not None and self._worker.is_alive() and self._ready.is_set() and not self._stop.is_set()

    async def start_worker(self):
        if self._worker and self._worker.is_alive():
            return
        self.store.initialize()
        self._stop.clear()
        self._ready.clear()
        self._worker = threading.Thread(target=self._consume, name="convlens-worker", daemon=True)
        self._worker.start()
        await asyncio.to_thread(self._ready.wait, 1)

    async def stop_worker(self):
        self._stop.set()
        self._wake.set()
        if self._worker:
            await asyncio.to_thread(self._worker.join, 5)


job_service = DurableJobService()
