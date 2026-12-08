import time

from app.jobs.models import JobRecord, JobResult, JobStatus, PredictionClass
from app.jobs.service import JobService


def test_comparison_reuses_first_result_and_deduplicates_cached_alias():
    service = JobService()
    result = JobResult(prediction={"topk": [{"class_id": 281}]}, assets_manifest={"input_job_id": "source"})
    source = JobRecord(job_id="source", model_id="resnet50", status=JobStatus.SUCCEEDED, result=result)
    alias = source.model_copy(update={"job_id": "alias"})
    assert service.comparison_for(source, start=False) is None

    comparison = service.comparison_for(source, start=True)
    assert comparison.model_id == "mobilenet_v2"
    assert service.comparison_for(alias, start=True) is comparison
    assert service._job_queue.qsize() == 1
    task = service._job_queue.get_nowait()
    assert task.input_path.parts[-2:] == ("source", "input.png")
    assert task.result.target_id == 281


def test_uploaded_comparison_retries_and_keeps_target_when_other_model_disagrees(client, monkeypatch):
    from app.jobs.service import job_service

    calls = []

    def measure(task):
        calls.append(task.result.target_id)
        if len(calls) == 1:
            raise OSError("read interrupted")
        return 0.14, PredictionClass(class_id=282, class_name="tiger cat", prob=0.23)

    monkeypatch.setattr("app.jobs.service.measure_prediction", measure)
    job_service._jobs["ready"] = JobRecord(
        job_id="ready", model_id="mobilenet_v2", status=JobStatus.SUCCEEDED,
        result=JobResult(prediction={"topk": [{"class_id": 281}]}),
    )
    uri = "/api/v1/jobs/ready/comparison"
    assert client.get(uri).status_code == 404
    assert client.post("/api/v1/jobs/missing/comparison").status_code == 404

    for expected_status in ["failed", "succeeded"]:
        assert client.post(uri).status_code == 200
        for _ in range(100):
            response = client.get(uri).json()
            if response["status"] == expected_status:
                break
            time.sleep(0.01)
        assert response["status"] == expected_status
    assert response["model_id"] == "resnet50"
    assert response["target_score"] == 0.14
    assert response["top_prediction"]["class_id"] == 282
    assert client.post(uri).json() == response
    assert calls == [281, 281]
