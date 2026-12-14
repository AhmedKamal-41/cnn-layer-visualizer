import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.routes import router
from app.gateway import create_gateway
from app.jobs.pipeline import run_inference
from app.local_app import JobArtifacts


def test_gateway_can_reopen_real_inference_and_serve_worker_images(
    worker_service, sample_image_bytes, tmp_path, monkeypatch
):
    worker = FastAPI()
    worker.include_router(router, prefix="/api/v1")
    monkeypatch.setattr("app.local_app.job_service", worker_service)
    worker.mount("/static", JobArtifacts(directory=tmp_path / "assets", check_dir=False))
    transport = httpx.ASGITransport(app=worker)
    stages = []

    observed_layers = []

    def inspect_progress(job_id, model_id, image_bytes, top_k, cam_layers, storage_dir, on_progress, on_takeaway):
        def record(stage, percent, message):
            stages.append((stage, percent))
            on_progress(stage, percent, message)

        def record_layer(takeaway):
            observed_layers.append(takeaway)
            on_takeaway(takeaway)

        return run_inference(job_id, model_id, image_bytes, top_k, cam_layers, storage_dir, record, record_layer)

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
        convolution = results["convolution"]
        assert [layer["takeaway"] for layer in convolution["layers"]] == observed_layers
        assert [item["layer_index"] for item in observed_layers] == list(range(20))
        assert any("Sobel" in ref["label"] for ref in convolution["reference_guide"])
        for layer in convolution["layers"]:
            indices = [i for group in layer["filter_groups"] for i in group["filter_indices"]]
            assert sorted(indices) == list(range(layer["output_channels"]))
        assert returning.get(results["input"]["image_url"]).content == sample_image_bytes
        overlay = results["gradcam"]["classes"][0]["overlays"][0]["url"]
        image = returning.get(overlay)
        assert image.status_code == 200
        assert image.headers["content-type"].startswith("image/")
        assert len(image.content) > 0
        channel_path = f"/api/v1/jobs/{job_id}/convolutions/0/filters/0/channels"
        for channel in (0, 2):
            selection = returning.get(f"{channel_path}/{channel}")
            assert selection.status_code == 200
            detail = selection.json()
            assert detail["input_channel"] == channel
            assert detail["contribution_png"].startswith("data:image/png;base64,")
        assert returning.get(f"{channel_path}/3").status_code == 404
        raw_input = f"/static/{job_id}/convolution/channel-data/0/input.npy"
        assert returning.get(raw_input).status_code == 404


def test_gateway_reports_temporary_worker_outage():
    def unavailable(request):
        raise httpx.ConnectError("worker restarting", request=request)

    with TestClient(create_gateway("http://analysis-worker", [], httpx.MockTransport(unavailable))) as client:
        assert client.get("/health").status_code == 200
        result = client.get("/api/v1/jobs/a-known-job")
        assert result.status_code == 503
        assert "retry-after" in result.headers


def test_saved_job_without_channel_steps_can_still_show_its_results(
    client, worker_service, saved_inference, sample_image_bytes, inference_result,
):
    inference_result.assets_manifest["convolution"] = {
        "input_url": "/static/old-crop.png",
        "layers": [{
            "name": "conv1", "input_channels": 3, "output_channels": 1, "groups": 1,
            "kernel_size": [1, 1], "output_size": [1, 1], "peak_regions": [0],
            "response_sheet": {"url": "/static/old-response.png", "columns": 1,
                               "rows": 1, "tile_width": 1, "tile_height": 1},
        }],
    }
    job = client.post(
        "/api/v1/jobs",
        files={"image": ("photo.png", sample_image_bytes, "image/png")},
        data={"model_id": "resnet18"},
    ).json()
    worker_service.run_one()
    path = f"/api/v1/jobs/{job['job_id']}"
    result = client.get(path).json()
    assert result["prediction"]["topk"][0]["class_name"] == "tabby"
    assert result["convolution"].get("reference_guide") is None
    assert result["convolution"]["layers"][0].get("filter_groups") is None
    assert result["convolution"]["layers"][0].get("takeaway") is None
    assert client.get(f"{path}/convolutions/0/filters/0/channels/0").status_code == 404
