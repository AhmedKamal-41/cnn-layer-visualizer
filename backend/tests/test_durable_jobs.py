import asyncio
from threading import Event, Thread

from app.jobs.durable import DurableJobService


def test_interrupted_job_reopens_and_replays_saved_upload(
    client, worker_service, tmp_path, sample_image_bytes, inference_result, monkeypatch
):
    response = client.post(
        "/api/v1/jobs",
        files={"image": ("photo.png", sample_image_bytes, "image/png")},
        data={"model_id": "resnet18", "cam_layers": "layer3,layer4", "top_k": "2"},
    )
    assert response.status_code == 200
    job_id = response.json()["job_id"]
    status_url = f"/api/v1/jobs/{job_id}"
    assert client.get(status_url).json()["status"] == "queued"

    # The process disappears after it claims the work but before it saves a result.
    assert worker_service.store.claim() is not None
    assert client.get(status_url).json()["status"] == "running"
    replacement = DurableJobService(db_path=tmp_path / "jobs.sqlite", storage_dir=tmp_path / "assets")
    replacement.store.recover()
    assert client.get(status_url).json()["status"] == "queued"

    stage_written = Event()
    finish = Event()

    def analyze(job_id, model_id, image_bytes, top_k, cam_layers, storage_dir, on_progress):
        assert model_id == "resnet18"
        assert image_bytes == sample_image_bytes
        assert top_k == 2 and cam_layers == ["layer3", "layer4"]
        on_progress("features", 55, "Rendering features for layer3")
        stage_written.set()
        assert finish.wait(10)
        return inference_result

    monkeypatch.setattr("app.jobs.durable.run_inference", analyze)
    consumer = Thread(target=replacement.run_one)
    consumer.start()
    try:
        assert stage_written.wait(10)
        pending = client.get(status_url).json()
        assert pending["status"] == "running"
        assert pending["stage"] == "features"
        assert pending["progress"] == 55
        assert pending["message"] == "Rendering features for layer3"
    finally:
        finish.set()
        consumer.join(10)
    assert not consumer.is_alive()
    completed = client.get(status_url).json()
    assert completed["job_id"] == job_id
    assert completed["status"] == "succeeded"
    assert completed["model"]["id"] == "resnet18"
    assert completed["prediction"]["topk"][0]["class_name"] == "tabby"
    assert completed["input"]["image_url"] == f"/static/{job_id}/input.png"
    assert replacement.store.claim() is None


def test_failure_is_durable_and_next_job_completes(
    worker_service, sample_image_bytes, inference_result, monkeypatch
):
    def analyze(job_id, model_id, *args, **kwargs):
        if model_id == "resnet18":
            raise ValueError("Example input error")
        return inference_result

    monkeypatch.setattr("app.jobs.durable.run_inference", analyze)
    first = asyncio.run(worker_service.create_job("resnet18", sample_image_bytes))
    next_job = asyncio.run(worker_service.create_job("mobilenet_v2", sample_image_bytes))
    worker_service.run_one()
    worker_service.run_one()
    worker_service.store.recover()
    assert asyncio.run(worker_service.get_job(first)).status == "failed"
    assert asyncio.run(worker_service.get_job(next_job)).status == "succeeded"
    assert worker_service.store.claim() is None


def test_expired_job_assets_are_removed_while_cached_upload_stays_available(
    worker_service, sample_image_bytes, saved_inference, monkeypatch
):
    from types import SimpleNamespace

    clock = [1_800_000_000.0]
    monkeypatch.setattr("app.jobs.store.time", SimpleNamespace(time=lambda: clock[0]))

    source = asyncio.run(worker_service.create_job("resnet18", sample_image_bytes))
    worker_service.run_one()
    clock[0] += 60
    duplicate = asyncio.run(worker_service.create_job("resnet18", sample_image_bytes))
    assert source != duplicate
    assert asyncio.run(worker_service.get_job(duplicate)).status == "succeeded"

    clock[0] += worker_service.store.retention_seconds - 30
    assert asyncio.run(worker_service.get_job(source)) is None
    worker_service.store.cleanup()
    assert not (worker_service.store.storage_dir / source).exists()
    result = asyncio.run(worker_service.get_job(duplicate))
    assert result.status == "succeeded"
    assert (worker_service.store.storage_dir / duplicate / "input.png").read_bytes() == sample_image_bytes
