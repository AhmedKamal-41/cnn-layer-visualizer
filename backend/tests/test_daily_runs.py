import asyncio
from types import SimpleNamespace

import httpx
from fastapi.testclient import TestClient

from app.gateway import create_gateway
from app.jobs.durable import DurableJobService
from app.jobs.store import DailyRunLimit
from app.local_app import app


def submit(client, image, model="resnet18", headers=None):
    return client.post(
        "/api/v1/jobs", headers=headers, data={"model_id": model},
        files={"image": ("photo.png", image, "image/png")},
    )


def test_gateway_limit_is_per_address_and_resets_at_midnight(
    worker_service, sample_image_bytes, monkeypatch,
):
    monkeypatch.setenv("RAILWAY_ENVIRONMENT_ID", "test")
    midnight = 21_000 * 86_400
    clock = [midnight - 1.25]
    monkeypatch.setattr("app.jobs.store.time", SimpleNamespace(time=lambda: clock[0]))
    gateway = create_gateway("http://worker", [], httpx.ASGITransport(app=app))
    with TestClient(gateway) as client:
        first = {"x-real-ip": "192.0.2.1"}
        for i in range(15):
            response = submit(client, sample_image_bytes, headers={**first, "x-forwarded-for": f"192.0.2.{i}"})
            assert response.status_code == 200
        job_id = response.json()["job_id"]
        blocked = submit(client, sample_image_bytes, "mobilenet_v2", headers={"x-real-ip": "::ffff:192.0.2.1"})
        assert blocked.status_code == 429
        assert blocked.headers["retry-after"] == "2"
        assert "15" in blocked.json()["detail"] and "midnight UTC" in blocked.json()["detail"]
        assert client.get(f"/api/v1/jobs/{job_id}").status_code == 200
        assert submit(client, sample_image_bytes, headers={"x-real-ip": "192.0.2.2"}).status_code == 200
        clock[0] = midnight
        assert submit(client, sample_image_bytes, headers=first).status_code == 200
        worker_service.store.cleanup()
        with worker_service.store.db() as db:
            assert [row[0] for row in db.execute("SELECT runs FROM daily_runs")] == [1]


def test_direct_uploads_ignore_forwarded_headers_and_rejections_are_free(
    client, sample_image_bytes, monkeypatch,
):
    monkeypatch.delenv("RAILWAY_ENVIRONMENT_ID", raising=False)
    monkeypatch.delenv("CONVLENS_PRIVATE_WORKER", raising=False)
    assert submit(client, sample_image_bytes, "invalid").status_code == 404
    with monkeypatch.context() as patch:
        patch.setattr("app.jobs.store.shutil.disk_usage", lambda _: SimpleNamespace(free=0))
        assert submit(client, sample_image_bytes).status_code == 503
    for i in range(16):
        headers = {"x-real-ip": f"192.0.2.{i}", "x-forwarded-for": f"192.0.2.{i}"}
        response = submit(client, sample_image_bytes, headers=headers)
        assert response.status_code == (200 if i < 15 else 429)


def test_only_new_comparisons_share_the_upload_limit(
    client, worker_service, sample_image_bytes, saved_inference,
):
    first = submit(client, sample_image_bytes).json()["job_id"]
    worker_service.run_one()
    second = submit(client, sample_image_bytes, "mobilenet_v2").json()["job_id"]
    worker_service.run_one()
    # Each cache hit still creates its own job and set of artifact links.
    for _ in range(12):
        assert submit(client, sample_image_bytes).json()["status"] == "succeeded"
    comparison = f"/api/v1/jobs/{first}/comparison"
    assert client.get(comparison).status_code == 404
    assert client.post(comparison).status_code == 200
    assert client.post(comparison).status_code == 200
    assert client.get(comparison).status_code == 200
    assert client.post(f"/api/v1/jobs/{second}/comparison").status_code == 429
    assert submit(client, sample_image_bytes).status_code == 429


def test_concurrent_submissions_share_one_last_slot_across_restarts(worker_service, sample_image_bytes):
    store = worker_service.store
    replacement = DurableJobService(db_path=store.db_path, storage_dir=store.storage_dir)

    async def race():
        for _ in range(14):
            await worker_service.create_job("resnet18", sample_image_bytes)
        return await asyncio.gather(
            *(service.create_job("resnet18", sample_image_bytes) for service in [worker_service, replacement] * 4),
            return_exceptions=True,
        )

    results = asyncio.run(race())
    assert sum(isinstance(result, str) for result in results) == 1
    assert sum(isinstance(result, DailyRunLimit) for result in results) == 7
    with store.db() as db:
        assert db.execute("SELECT COUNT(*) FROM jobs").fetchone()[0] == 15
