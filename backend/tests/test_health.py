import asyncio


def test_worker_health_tracks_consumer(client, worker_service):
    assert client.get("/api/v1/health").status_code == 503
    asyncio.run(worker_service.start_worker())
    try:
        response = client.get("/api/v1/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}
    finally:
        asyncio.run(worker_service.stop_worker())
    assert client.get("/api/v1/health").status_code == 503
