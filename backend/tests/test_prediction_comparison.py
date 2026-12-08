from app.jobs.models import PredictionClass


def test_uploaded_comparison_reuses_results_and_retries(
    client, worker_service, sample_image_bytes, saved_inference, monkeypatch
):
    uri = "/api/v1/jobs"
    upload = {"image": ("photo.png", sample_image_bytes, "image/png")}
    fields = {"model_id": "mobilenet_v2"}
    source = client.post(uri, files=upload, data=fields).json()["job_id"]
    compare = f"{uri}/{source}/comparison"
    assert client.post(compare).status_code == 409
    worker_service.run_one()
    assert client.get(compare).status_code == 404
    assert client.post(f"{uri}/missing/comparison").status_code == 404
    duplicate = client.post(uri, files=upload, data=fields).json()["job_id"]
    alias = f"{uri}/{duplicate}/comparison"

    targets = []

    def measure(task):
        assert task.input_path.read_bytes() == sample_image_bytes
        targets.append(task.result.target_id)
        if len(targets) == 1:
            raise OSError("read interrupted")
        return 0.14, PredictionClass(class_id=282, class_name="tiger cat", prob=0.23)

    monkeypatch.setattr("app.jobs.durable.measure_prediction", measure)
    for expected in ["failed", "succeeded"]:
        assert client.post(compare).json()["status"] == "queued"
        assert client.post(alias).json()["status"] == "queued"
        worker_service.run_one()
        outcome = client.get(alias).json()
        assert outcome["status"] == expected

    assert outcome["model_id"] == "resnet50"
    assert outcome["target_score"] == 0.14
    assert outcome["top_prediction"]["class_id"] == 282
    assert client.post(compare).json() == outcome
    assert targets == [281, 281]
