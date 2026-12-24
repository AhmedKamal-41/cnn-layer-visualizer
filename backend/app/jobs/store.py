"""Transactional FIFO queue and job records, kept outside the public artifacts directory."""

import hashlib
import json
import os
import shutil
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from app.inspect.channel_steps import release_unused_weights
from app.jobs.comparison import Comparison
from app.jobs.models import JobRecord

DAILY_RUN_LIMIT = 15
SECONDS_PER_DAY = 86_400


class QueueFull(Exception):
    pass


class DailyRunLimit(Exception):
    def __init__(self, retry_after: int):
        super().__init__(f"This IP address has used all {DAILY_RUN_LIMIT} runs for today. Try again at midnight UTC.")
        self.retry_after = retry_after


def reserve_run(db: sqlite3.Connection, client_ip: str, now: float) -> None:
    """Charge only if the enclosing queue transaction commits."""
    day, elapsed = divmod(int(now), SECONDS_PER_DAY)
    visitor = hashlib.sha256(f"{day}:{client_ip}".encode()).digest()
    update = db.execute(
        "INSERT INTO daily_runs(day,visitor,runs) VALUES(?,?,1) "
        "ON CONFLICT(day,visitor) DO UPDATE SET runs=runs+1 WHERE runs<?",
        (day, visitor, DAILY_RUN_LIMIT),
    )
    if not update.rowcount:
        raise DailyRunLimit(SECONDS_PER_DAY - elapsed)


class JobStore:
    def __init__(self, db_path: Path, storage_dir: Path, retention_seconds: float):
        self.db_path = db_path
        self.storage_dir = storage_dir
        self.retention_seconds = retention_seconds
        self.initialized = False

    @contextmanager
    def db(self, write=False):
        if not self.initialized:
            self.initialize()
        db = sqlite3.connect(self.db_path, timeout=15)
        db.row_factory = sqlite3.Row
        try:
            if write:
                db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        finally:
            db.close()

    def initialize(self):
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.db_path, timeout=15)
        try:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY, kind TEXT NOT NULL, source TEXT, cache_key TEXT,
                    created REAL NOT NULL, expires REAL, status TEXT NOT NULL, attempts INTEGER DEFAULT 0,
                    record TEXT NOT NULL, image BLOB, params TEXT
                );
                CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(status,created);
                CREATE INDEX IF NOT EXISTS jobs_cache ON jobs(cache_key,status);
                CREATE TABLE IF NOT EXISTS daily_runs (
                    day INTEGER NOT NULL, visitor BLOB NOT NULL, runs INTEGER NOT NULL,
                    PRIMARY KEY(day, visitor)
                );
            """)
            self.initialized = True
        finally:
            db.close()

    def create(self, job, image, top_k, cam_layers, cache_key, client_ip):
        with self.db(write=True) as db:
            now = time.time()
            reserve_run(db, client_ip, now)
            if shutil.disk_usage(self.storage_dir).free < len(image) + 64 * 1024 * 1024:
                raise QueueFull("Analysis storage is temporarily full. Please try again later.")
            hit = db.execute(
                "SELECT id,record FROM jobs WHERE cache_key=? AND kind='analysis' AND status='succeeded' "
                "AND expires>? ORDER BY created DESC LIMIT 1", (cache_key, now)
            ).fetchone()
            expires = None
            if hit and (self.storage_dir / hit["id"] / "input.png").is_file():
                # Separate capability URLs and expiration for each upload. Hard links share the
                # large image bytes while either result is still alive.
                shutil.copytree(self.storage_dir / hit["id"], self.storage_dir / job.job_id, copy_function=os.link)
                cached = JobRecord.model_validate_json(hit["record"].replace(hit["id"], job.job_id))
                expires = now + self.retention_seconds
                job = cached.model_copy(update={
                    "created_at": job.created_at, "expires_at": datetime.fromtimestamp(expires, timezone.utc),
                    "message": "Loaded the completed analysis from cache.",
                })
                image = None
            elif db.execute("SELECT count(*) FROM jobs WHERE status IN ('queued','running')").fetchone()[0] >= 32:
                raise QueueFull("The analysis queue is full. Try another upload shortly.")
            db.execute("INSERT INTO jobs(id,kind,cache_key,created,expires,status,record,image,params) "
                       "VALUES(?,'analysis',?,?,?,?,?,?,?)",
                       (job.job_id, cache_key, now, expires, job.status, job.model_dump_json(), image,
                        json.dumps([top_k, cam_layers])))
        return job.job_id

    def get(self, job_id):
        with self.db() as db:
            row = db.execute("SELECT record FROM jobs WHERE id=? AND kind='analysis' "
                             "AND (expires IS NULL OR expires>?)", (job_id, time.time())).fetchone()
        return JobRecord.model_validate_json(row[0]) if row else None

    def has_assets(self, job_id):
        with self.db() as db:
            row = db.execute("SELECT 1 FROM jobs WHERE id=? AND kind='analysis' AND status='succeeded' "
                             "AND expires>?", (job_id, time.time())).fetchone()
        return row is not None

    def claim(self):
        with self.db(write=True) as db:
            row = db.execute("SELECT id,kind,record FROM jobs WHERE status='queued' ORDER BY created,rowid LIMIT 1").fetchone()
            if not row:
                return None
            record = json.loads(row["record"])
            record["status"] = "running"
            if row["kind"] == "analysis":
                record.update(stage="model", message="Preparing the model", progress=1, layer_takeaways=[])
            db.execute("UPDATE jobs SET status='running',record=?,attempts=attempts+1 WHERE id=?",
                       (json.dumps(record), row["id"]))
            return row["kind"], row["id"]

    def work(self, job_id):
        with self.db() as db:
            return db.execute("SELECT record,source,image,params,attempts FROM jobs WHERE id=?", (job_id,)).fetchone()

    def report(self, job_id, stage, percent, message):
        with self.db(write=True) as db:
            db.execute("UPDATE jobs SET record=json_set(record,'$.stage',?,'$.progress',?,'$.message',?) "
                       "WHERE id=? AND status='running'", (stage, percent, message, job_id))

    def report_layer(self, job_id, attempt, takeaway):
        # Append once, in execution order. Retried work starts with a fresh array.
        with self.db(write=True) as db:
            db.execute(
                "UPDATE jobs SET record=json_insert(record,'$.layer_takeaways[#]',json(?)) "
                "WHERE id=? AND attempts=? AND status='running' "
                "AND json_array_length(record,'$.layer_takeaways')=?",
                (json.dumps(takeaway, allow_nan=False), job_id, attempt, takeaway["layer_index"]),
            )

    def remove_partial_artifacts(self, job_id):
        path = self.storage_dir / job_id
        if path.exists():
            shutil.rmtree(path)

    def finish(self, job_id, record):
        if isinstance(record, JobRecord) and record.status == "failed":
            self.remove_partial_artifacts(job_id)
        expires = time.time() + self.retention_seconds
        if isinstance(record, JobRecord):
            record.expires_at = datetime.fromtimestamp(expires, timezone.utc)
        with self.db(write=True) as db:
            db.execute("UPDATE jobs SET status=?,record=?,expires=?,image=NULL WHERE id=?",
                       (record.status, record.model_dump_json(), expires, job_id))

    def recover(self):
        with self.db(write=True) as db:
            rows = db.execute("SELECT id,kind,attempts,record FROM jobs WHERE status='running'").fetchall()
            for row in rows:
                record = json.loads(row["record"])
                retry = row["attempts"] < 3
                record["status"] = "queued" if retry else "failed"
                expires = None if retry else time.time() + self.retention_seconds
                if row["kind"] == "analysis":
                    record["message"] = ("Worker restarted. Waiting to resume analysis." if retry else
                                         "The worker repeatedly stopped during this analysis. Try a smaller image.")
                    if retry:
                        record.update(stage="queued", progress=0, layer_takeaways=[])
                    else:
                        self.remove_partial_artifacts(row["id"])
                        record["expires_at"] = datetime.fromtimestamp(expires, timezone.utc).isoformat()
                db.execute("UPDATE jobs SET status=?,record=?,expires=?,image=CASE WHEN ? THEN image ELSE NULL END "
                           "WHERE id=?", (record["status"], json.dumps(record), expires, retry, row["id"]))

    def comparison(self, job, start, client_ip):
        with self.db(write=start) as db:
            parent = db.execute("SELECT cache_key FROM jobs WHERE id=? AND kind='analysis' AND expires>?",
                                (job.job_id, time.time())).fetchone()
            if not parent:
                return None
            key = "comparison:" + (parent[0] or job.job_id)
            row = db.execute("SELECT status,record FROM jobs WHERE id=? AND (expires IS NULL OR expires>?)",
                             (key, time.time())).fetchone()
            if row and (not start or row["status"] != "failed"):
                return Comparison.model_validate_json(row["record"])
            if not start:
                return None
            reserve_run(db, client_ip, time.time())
            model = "resnet50" if job.model_id == "mobilenet_v2" else "mobilenet_v2"
            result = Comparison(model_id=model, target_id=job.result.prediction["topk"][0]["class_id"])
            db.execute("INSERT OR REPLACE INTO jobs(id,kind,source,created,status,record) "
                       "VALUES(?,'comparison',?,?,'queued',?)", (key, job.job_id, time.time(), result.model_dump_json()))
            return result

    def cleanup(self):
        with self.db(write=True) as db:
            db.execute("DELETE FROM daily_runs WHERE day<?", (int(time.time()) // SECONDS_PER_DAY,))
            expired = db.execute("SELECT id,kind FROM jobs WHERE expires<=? AND id NOT IN "
                                 "(SELECT source FROM jobs WHERE kind='comparison' AND status IN ('queued','running'))",
                                 (time.time(),)).fetchall()
            for row in expired:
                if row["kind"] == "analysis":
                    self.remove_partial_artifacts(row["id"])
                db.execute("DELETE FROM jobs WHERE id=?", (row["id"],))
            # An interrupted cache-hit transaction can leave an uncommitted hard-link directory.
            known = {row[0] for row in db.execute("SELECT id FROM jobs WHERE kind='analysis'")}
            for path in self.storage_dir.iterdir():
                if path.name in known or not path.is_dir() or path.is_symlink():
                    continue
                try:
                    UUID(path.name)
                except ValueError:
                    continue
                self.remove_partial_artifacts(path.name)
            release_unused_weights(self.storage_dir)
