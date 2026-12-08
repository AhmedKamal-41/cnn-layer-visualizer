import httpx
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.testclient import TestClient

from app.api.v1.routes import router
from app.gateway import create_gateway
from app.jobs.pipeline import run_inference


def test_gateway_can_reopen_real_inference_and_serve_worker_images(
    worker_service, sample_image_bytes, tmp_path, monkeypatch
):
    worker = FastAPI()
    worker.include_router(router, prefix="/api/v1")
    worker.mount("/static", StaticFiles(directory=tmp_path / "assets", check_dir=False))
    transport = httpx.ASGITransport(app=worker)
    stages = []

    def inspect_progress(job_id, model_id, image_bytes, top_k, cam_layers, storage_dir, on_progress):
        def record(stage, percent, message):
            stages.append((stage, percent))
            on_progress(stage, percent, message)

        return run_inference(job_id, model_id, image_bytes, top_k, cam_layers, storage_dir, record)

    monkeypatch.setattr("app.jobs.durable.run_inference", inspect_progress)
    with TestClient(create_gateway("http://analysis-worker", [], transport)) as first:
        response = first.post(
            "/api/v1/jobs",
            files={"image": ("photo.png", sample_image_bytes, "image/png")},
            data={"model_id": "resnet18", "cam_layers": "layer4", "top_k": "1"},
        )
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        assert response.json()["status"] == "queued"
        job_id = response.json()["job_id"]

    # No gateway instance or HTTP client is alive during inference.
    worker_service.run_one()
    assert list(dict.fromkeys(stage for stage, _ in stages)) == [
        "model", "preprocess", "prediction", "features", "heatmaps", "saving"
    ]
    percents = [pct for _, pct in stages]
    assert percents == sorted(percents)

    with TestClient(create_gateway("http://analysis-worker", [], transport)) as returning:
        results = returning.get(f"/api/v1/jobs/{job_id}").json()
        assert results["status"] == "succeeded"
        assert results["job_id"] == job_id
        assert returning.get(results["input"]["image_url"]).content == sample_image_bytes
        overlay = results["gradcam"]["classes"][0]["overlays"][0]["url"]
        image = returning.get(overlay)
        assert image.status_code == 200
        assert image.headers["content-type"].startswith("image/")
        assert len(image.content) > 0


def test_gateway_reports_temporary_worker_outage():
    def unavailable(request):
        raise httpx.ConnectError("worker restarting", request=request)

    with TestClient(create_gateway("http://analysis-worker", [], httpx.MockTransport(unavailable))) as client:
        assert client.get("/health").status_code == 200
        result = client.get("/api/v1/jobs/a-known-job")
        assert result.status_code == 503
        assert "retry-after" in result.headers
