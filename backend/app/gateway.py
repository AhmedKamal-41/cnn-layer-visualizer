"""Public API façade. Torch, model weights and private artifact storage live on the worker."""

from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from starlette.background import BackgroundTask

from app.core.client_ip import client_ip


def create_gateway(worker_url, cors_origins, transport=None):
    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(
            base_url=worker_url.rstrip("/") + "/",
            timeout=httpx.Timeout(30.0, connect=5.0),
            transport=transport,
            trust_env=False,
        ) as client:
            app.state.worker = client
            yield

    app = FastAPI(title="ConvLens API", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=cors_origins, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])

    @app.get("/health")
    async def liveness():
        return {"status": "ok"}

    @app.api_route("/api/v1/{path:path}", methods=["GET", "POST", "HEAD"])
    @app.api_route("/static/{path:path}", methods=["GET", "HEAD"])
    async def forward(request: Request, path: str):
        # Keep the configured private origin even for escaped slashes or an absolute-looking path.
        client = request.app.state.worker
        url = client.base_url.copy_with(raw_path=request.scope["raw_path"], query=None)
        if request.url.query:
            url = url.copy_with(query=request.scope["query_string"])
        headers = {k: v for k, v in request.headers.items()
                   if k.lower() in {"content-type", "content-length", "range", "if-none-match", "if-modified-since"}}
        if request.method == "POST":
            headers["x-real-ip"] = client_ip(request)
        body = request.stream() if request.method == "POST" else None
        try:
            upstream = await client.send(client.build_request(request.method, url, headers=headers,
                                                              content=body), stream=True)
        except httpx.RequestError:
            return JSONResponse({"detail": "The analysis worker is reconnecting. Try again shortly."},
                                status_code=503, headers={"Retry-After": "3"})
        forwarded = {k: v for k, v in upstream.headers.items()
                     if k.lower() in {"content-type", "content-length", "content-encoding", "etag",
                                      "last-modified", "accept-ranges", "content-range", "cache-control", "retry-after"}}
        if request.url.path.startswith("/api/v1/jobs"):
            forwarded["cache-control"] = "no-store"
        return StreamingResponse(upstream.aiter_raw(), status_code=upstream.status_code, headers=forwarded,
                                 background=BackgroundTask(upstream.aclose))

    return app
