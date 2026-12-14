"""Shared pytest fixtures for backend tests."""

import tempfile
import io
from pathlib import Path
from typing import Generator

import pytest
from PIL import Image
from fastapi.testclient import TestClient

from app.jobs.durable import DurableJobService
from app.jobs.models import JobResult
from app.main import app


@pytest.fixture(scope="session")
def tmp_storage_dir() -> Generator[Path, None, None]:
    """Create a temporary storage directory for tests."""
    with tempfile.TemporaryDirectory() as tmpdir:
        yield Path(tmpdir)


@pytest.fixture
def sample_image() -> Image.Image:
    """Create a small test image (224x224 RGB)."""
    return Image.new("RGB", (224, 224), color=(128, 128, 128))


@pytest.fixture
def sample_image_bytes(sample_image: Image.Image) -> bytes:
    """Convert sample image to bytes (PNG format)."""
    buffer = io.BytesIO()
    sample_image.save(buffer, format="PNG")
    buffer.seek(0)
    return buffer.getvalue()


@pytest.fixture
def worker_service(tmp_path, monkeypatch):
    service = DurableJobService(db_path=tmp_path / "jobs.sqlite", storage_dir=tmp_path / "assets")
    monkeypatch.setattr("app.api.v1.routes.job_service", service)
    return service


@pytest.fixture
def inference_result():
    return JobResult(prediction={"topk": [{"class_id": 281, "class_name": "tabby", "prob": 0.8}]})


@pytest.fixture
def saved_inference(inference_result, monkeypatch):
    def analyze(job_id, model_id, image_bytes, top_k, cam_layers, storage_dir, on_progress, on_takeaway):
        image = storage_dir / job_id / "input.png"
        image.parent.mkdir(parents=True, exist_ok=True)
        image.write_bytes(image_bytes)
        return inference_result

    monkeypatch.setattr("app.jobs.durable.run_inference", analyze)


@pytest.fixture
def client(worker_service):
    # Drive the consumer explicitly in tests that assert queued or running states.
    client = TestClient(app)
    yield client
    client.close()
