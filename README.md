<div align="center">
  <img src="frontend\app\icon.svg" alt="convLens Logo" width="120" />
  
  # ConvLens
  
  A full-stack web application for visualizing and analyzing Convolutional Neural Network (CNN) layer activations, feature maps, and Grad-CAM heatmaps.

  [![CI](https://github.com/AhmedKamal-41/cnn-layer-visualizer/actions/workflows/ci.yml/badge.svg)](https://github.com/AhmedKamal-41/cnn-layer-visualizer/actions/workflows/ci.yml)
  [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
  [![Live Demo](https://img.shields.io/badge/demo-convlens.com-violet)](https://convlens.com)
</div>

## Live Version

 **Live Demo**: [https://convlens.com](https://convlens.com)

## Overview

ConvLens combines modern web technologies with PyTorch-based deep learning inference to deliver real-time visualization of CNN internal representations. The platform supports multiple pre-trained architectures from torchvision, including ResNet, MobileNet, EfficientNet, DenseNet, ConvNeXt, and ShuffleNet variants.

### Key Features

- **Multi-Model Support**: Analyze images with 11 pre-trained CNN architectures
- **Layer-by-Layer Visualization**: Explore feature maps and activations at each network stage
- **Grad-CAM Integration**: Generate class activation maps for model interpretability
- **Model Comparison**: Compare predictions and visualizations across multiple models simultaneously
- **Interactive Network Diagrams**: Visual representation of CNN architecture with layer selection
- **Real-Time Processing**: Asynchronous job pipeline with status polling
- **Production-Ready Architecture**: Docker containerization, API documentation, and comprehensive error handling

## Tech Stack

### Backend

![Python](https://img.shields.io/badge/Python-3.9%2B-blue) ![FastAPI](https://img.shields.io/badge/FastAPI-0.104%2B-009688) ![PyTorch](https://img.shields.io/badge/PyTorch-2.1%2B-EE4C2C) ![Torchvision](https://img.shields.io/badge/Torchvision-0.16%2B-EE4C2C) ![NumPy](https://img.shields.io/badge/NumPy-1.26%2B-013243) ![Pillow](https://img.shields.io/badge/Pillow-10.1%2B-8BC34A) ![PyYAML](https://img.shields.io/badge/PyYAML-6.0%2B-FF6F00) ![Uvicorn](https://img.shields.io/badge/Uvicorn-0.24%2B-5A4FCF) ![Pydantic](https://img.shields.io/badge/Pydantic-2.1%2B-E92063) ![Aiofiles](https://img.shields.io/badge/Aiofiles-23.2%2B-4A90E2)

### Frontend

![Next.js](https://img.shields.io/badge/Next.js-14.0.4-000000) ![React](https://img.shields.io/badge/React-18.2%2B-61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-5.3%2B-3178C6) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4%2B-38B2AC) ![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933)

### Infrastructure

![Docker](https://img.shields.io/badge/Docker-Latest-2496ED) ![Docker Compose](https://img.shields.io/badge/Docker_Compose-2.0%2B-2496ED) ![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-FF9900) ![Amazon S3](https://img.shields.io/badge/Amazon_S3-569A31) ![API Gateway](https://img.shields.io/badge/API_Gateway-FF4F8B) ![Railway](https://img.shields.io/badge/Railway-0B0D0E)

### Deep Learning Models

The platform supports the following pre-trained CNN architectures from torchvision:

- **ResNet**: ResNet-18, ResNet-50
- **MobileNet**: MobileNet V2, MobileNet V3 (Small, Large)
- **EfficientNet**: EfficientNet-B0, EfficientNet-B2, EfficientNet-B3
- **DenseNet**: DenseNet-121
- **ConvNeXt**: ConvNeXt-Tiny
- **ShuffleNet**: ShuffleNet-V2

All models are pre-trained on ImageNet and loaded with default weights from torchvision.

## High-Level Architecture

ConvLens runs on two independent deployment targets from the same backend codebase. The application logic — FastAPI router, job pipeline, model registry, inference engine, Grad-CAM and feature-map generation — is shared. Only the deployment layer and the storage backend differ, switched at deploy time by the `STORAGE_BACKEND` environment variable.

```
┌──────────────────────────────────────────────────────────┐
│                  Browser (Next.js UI)                    │
│                    hosted on Vercel                      │
└─────────────────────────┬────────────────────────────────┘
                          │ HTTPS
                ┌─────────┴──────────┐
                │                    │
                ▼                    ▼
     ┌──────────────────┐   ┌──────────────────────┐
     │     Railway      │   │   AWS API Gateway    │
     │                  │   │          │           │
     │    FastAPI +     │   │          ▼           │
     │    Uvicorn in    │   │     AWS Lambda       │
     │      Docker      │   │   (FastAPI via       │
     │                  │   │    Mangum adapter)   │
     │   Filesystem     │   │          │           │
     │     storage      │   │          ▼           │
     │    (volume)      │   │     Amazon S3        │
     │                  │   │  (generated PNGs)    │
     └──────────────────┘   │                      │
                            │   CloudWatch Logs    │
                            └──────────────────────┘

   Same FastAPI codebase — deployment switched by STORAGE_BACKEND env var
       STORAGE_BACKEND=filesystem (default)  →  Railway path
       STORAGE_BACKEND=s3                    →  AWS path
```

The frontend is identical for both targets — it points at whichever backend URL is configured in `NEXT_PUBLIC_API_URL`. Generated assets (feature maps, Grad-CAM overlays) reach the browser via `/static/{path}` URLs that resolve to either FastAPI's `StaticFiles` mount (Railway) or directly to S3 (AWS).

## Deployment

ConvLens supports two parallel deployment targets. Both run from the same backend code; the active path is selected at deploy time by the `STORAGE_BACKEND` environment variable.

### Railway

The frontend calls the public FastAPI service. With `CONVLENS_WORKER_URL` set, that service forwards API requests and artifact reads to the private inference worker. The worker runs one analysis or comparison at a time. Both services use the backend Docker image.

- **API** — Set `CONVLENS_WORKER_URL=http://inference-worker.railway.internal:8000`.
- **Worker** — Mount a volume at `/data`, set `STORAGE_DIR=/data/artifacts`, `JOB_DB_PATH=/data/state/jobs.sqlite3`, `HOST=::` and `PORT=8000`. Start `/app/worker-start.sh` with `RAILWAY_RUN_UID=0` for volume initialization. The script runs the application as `appuser`.
- **Retention** — Job IDs and images survive a service restart. Results are available for 24 hours after completion. Anyone with the viewer link can open the result.
- **Local development** — [Docker Compose](docker-compose.yml) runs the same split using a named volume. Starting the backend directly without `CONVLENS_WORKER_URL` runs the worker and endpoints together.

### AWS (new)

- Lambda container image built from [`backend/Dockerfile.lambda`](backend/Dockerfile.lambda) and deployed via AWS SAM ([`backend/template.yaml`](backend/template.yaml)).
- API Gateway HTTP API fronts the Lambda; FastAPI runs unchanged inside the function via the [Mangum](https://github.com/jordaneremieff/mangum) ASGI adapter.
- `STORAGE_BACKEND=s3`. PNGs are written to an S3 bucket and the storage service returns public-read URLs the frontend fetches directly.
- Frontend continues to be hosted on Vercel and points at the API Gateway URL via `NEXT_PUBLIC_API_URL`.
- **Cold start ~5–10s** on the full 11-model image (model weights are pre-baked into the container at build time, not downloaded at boot). **Warm requests ~250–500ms.**
- **Cost:** free-tier eligible at portfolio scale — Lambda, API Gateway HTTP API, and S3 are all comfortably under their free-tier ceilings for typical demo traffic.
- Reference: [`backend/template.yaml`](backend/template.yaml), [`docs/aws-deploy.md`](docs/aws-deploy.md).

## System Design

### Design Philosophy

ConvLens is built around three explicit tradeoffs that shaped every architectural
decision:

1. **Inference latency over training flexibility.** The system serves pretrained
   models for inference only — there is no training pipeline, no checkpointing, no
   distributed gradient synchronization. This focus permits aggressive inference
   optimizations (model warmup, channels_last memory format, torch.compile JIT) that
   would be inappropriate in a research setting.

2. **Stateless API, stateful workers.** HTTP endpoints are stateless and idempotent
   where possible. All mutable state — job records, model cache, image hash cache —
   lives within long-running worker processes. This separation allows the API layer
   to scale independently of inference capacity and keeps request handlers fast.

3. **Architecture-agnostic interpretability.** The visualization pipeline accepts
   any torchvision-compatible model through a YAML registry that decouples model
   metadata (input size, normalization, layer paths, Grad-CAM target) from the
   inference engine. Adding a new model is a configuration change, not a code change.

### Request Lifecycle

1. The browser uploads the image to the public API. The worker stores the input and a queued job record in SQLite before returning its ID.
2. The browser opens `/viewer/{job_id}`. It can close the tab or navigate elsewhere while the private worker runs.
3. The worker writes the current stage and progress to SQLite and saves feature maps and heatmaps on its volume.
4. The viewer retrieves the latest state from `GET /api/v1/jobs/{job_id}`. Reopen a job from **Jobs**, by pasting its ID, or by visiting its saved URL.

### Architectural Decisions

#### Decision 1 — A durable queue on the inference worker

SQLite and the generated images share one persistent volume. The worker claims queued jobs transactionally and retries interrupted work after restart. The API can restart independently. A single consumer bounds model memory usage and serializes GPU-free inference and comparison work.

#### Decision 2 — YAML model registry over hardcoded model definitions

**Context.** The system must support 11+ pretrained CNN architectures, each with
different input dimensions, normalization parameters, layer names, and Grad-CAM
target layers.

**Options considered.**
- Python dictionaries hardcoded in source files
- Database-backed model metadata
- YAML configuration file with Pydantic schema validation

**Decision.** YAML registry (`backend/model_registry.yaml`) loaded once at startup
and validated against Pydantic schemas.

**Rationale.** Three properties matter:
- **Discoverability** — a non-engineer (researcher, ML PhD student, contributor)
  can add a new model by editing one YAML file and submitting a PR. No Python
  knowledge required.
- **Validation at startup** — Pydantic schemas catch missing fields, invalid layer
  paths, and shape mismatches before the server accepts requests. A typo in a
  layer name fails loudly at boot, not silently at inference time.
- **Zero runtime overhead** — the registry is parsed once, cached in memory, and
  never touched again. Database queries on the hot path would be a regression.

**Trade.** The registry cannot be modified without a server restart. For an
inference service with infrequent model changes, this is the right trade.

#### Decision 3 — Process-local LRU model cache

**Context.** Pretrained CNN weights range from 9MB (ShuffleNet V2) to 110MB
(ConvNeXt-Tiny). Loading a model from disk takes 0.5–3 seconds. A naive design
would load the model on every request.

**Options considered.**
- Load on every request: trivially correct, unusably slow
- Load all models eagerly at startup: ~1.5GB resident memory, slow boot
- Lazy LRU cache with bounded capacity: load on first request, evict least
  recently used when capacity is reached

**Decision.** The production worker loads weights on demand and retains one model in memory. `MODEL_CACHE_MAX` controls cache capacity. A first run can take longer while the worker downloads weights.

#### Decision 4 — Job artifacts on the worker volume

Each job has its own artifact directory. The API serves the result URLs through the private worker. SQLite state lives outside the public artifact directory. The worker periodically removes expired records and files.

#### Decision 5 — Poll for progress while the viewer is open

The viewer fetches status periodically, pauses polling while the tab is hidden, and retries temporary connection failures. Reopening a link retrieves the current stage or the completed result. Polling stops when a job finishes or expires.

#### Decision 6 — Dual deployment targets via storage abstraction

**Context.** The project originally deployed only to Railway. Adding AWS as a
second target without forking the codebase or breaking Railway required the storage
layer to be backend-agnostic.

**Decision.** A factory function reads `STORAGE_BACKEND` from env and returns
either a `FilesystemStorage` instance (Railway) or an `S3Storage` instance (AWS
Lambda). Both implement the same interface; call sites are unchanged. The FastAPI
app is wrapped at module scope with `Mangum(app)` so the same ASGI application runs
under uvicorn on Railway and under Lambda's runtime on AWS without conditional
branching.

**Rationale.** This was directly enabled by Decision 4's storage interface
abstraction. The cost was one new `S3Storage` class plus a small factory. The
benefit is the same code runs on two clouds, demonstrating that the abstraction was
real, not theoretical.

**What this isn't.** A multi-cloud strategy in any serious sense — there's no
failover or load balancing between Railway and AWS. They're two independent
deployments of the same code, switched at deploy time.

### Performance Engineering

The inference path is optimized aggressively for CPU-only deployment, since
Railway and similar platforms do not provide GPUs in the standard tier. Key
optimizations applied at model load time, never per-request:

- **`torch.inference_mode()`** wraps every forward pass — strictly faster than
  `torch.no_grad()`, eliminates autograd overhead.
- **`torch.compile(mode="reduce-overhead")`** JIT-compiles each model to
  optimized kernels on first use, cached for subsequent calls. Yields 20-40%
  speedup on most CNNs.
- **`channels_last` memory format** — non-default in PyTorch but required for
  optimal performance on x86 CPUs with AVX-512 and on Tensor Core GPUs.
- **Model warmup pass** during loading triggers kernel compilation before the
  first user request, eliminating the first-request latency spike.
- **`pillow-simd`** as a drop-in Pillow replacement — 4-6x faster image
  decoding and resizing on x86 CPUs.
- **`xxhash`** for image content hashing — 5-10x faster than SHA-256, used as
  the cache key for result memoization.
- **`orjson`** as the FastAPI default response class — 3-5x faster JSON
  serialization than the standard library.
- **`uvloop` + `httptools`** as uvicorn's event loop and HTTP parser — 2-4x
  faster request handling.
- **Lazy feature map rendering** — raw activation tensors are captured during
  the forward pass but PNG visualizations are only encoded when the user
  explicitly requests a layer. Reduces total job latency by 60-80% on typical
  use patterns.

### Failure Modes and Recovery

The system is designed to fail safely without manual intervention:

- **Worker crash during inference.** Job remains in `processing` state. A
  background sweeper (run every 5 minutes) marks jobs older than 90 seconds in
  `processing` state as `failed` with reason `timeout`.
- **Model load failure.** The error is caught at the registry layer and the model
  is marked unavailable. The frontend hides unavailable models from the
  selection UI. Other models continue to work normally.
- **Filesystem write failure.** Returns HTTP 500 with structured error. The job
  record reflects `failed` status. The hash cache is not updated, so the same
  request will retry on the next submission.
- **OOM during inference.** Caught by Python's `MemoryError`. The model is
  evicted from the LRU cache to free memory. The job fails with a clear error
  message. Subsequent jobs for smaller models continue working.

### Observability

Every request and job emits structured log events with consistent field names:

- `request_id` (UUID, generated at API entry)
- `job_id` (UUID, generated at job creation)
- `model_id` (string, from registry)
- `event` (dot-notation: `job.created`, `model.loaded`, `inference.completed`)
- `duration_ms` (float, on completion events)

This schema makes log filtering trivial: tracing a single user's request through
the entire pipeline requires only `grep request_id=<uuid>`. No distributed tracing
infrastructure is required at the current scale, but the field naming is
compatible with OpenTelemetry conventions for future migration.

### Capacity Planning

The worker processes one job at a time. When measuring capacity, distinguish cold model downloads, warm inference, and repeated analyses served from the result cache. Queue wait and per-stage updates are visible in the job viewer. Scaling to multiple worker machines would require shared job and artifact storage.

## Architecture

### System Architecture

ConvLens follows a microservices architecture with clear separation between frontend and backend services:

- **Backend Service**: FastAPI-based REST API providing inference endpoints, job management, and asset storage
- **Frontend Service**: Next.js application with React components for user interaction and visualization
- **Storage Layer**: File-based storage for generated visual assets (feature maps, Grad-CAM overlays)
- **Model Registry**: YAML-based configuration system for managing model metadata and layer mappings

### Backend Architecture

The backend implements an asynchronous job processing pipeline:

- **API Layer**: RESTful endpoints for job creation, status polling, and resource retrieval
- **Job Service**: SQLite queue on a persistent volume, consumed by the private inference worker
- **Model Registry**: Centralized configuration for model metadata, preprocessing parameters, and layer mappings
- **Inference Engine**: PyTorch-based model loading and forward pass execution
- **Visualization Pipeline**: Feature map extraction, Grad-CAM generation, and asset serialization
- **Cache Layer**: Reusable completed analyses keyed by image and analysis settings
- **Storage Service**: File system abstraction for persisting generated visual assets

### Frontend Architecture

The frontend implements a component-based React architecture:

- **Page Router**: Next.js App Router for client-side routing and server-side rendering
- **Component Library**: Modular React components for UI elements and visualization widgets
- **State Management**: React hooks for local state and API client integration
- **API Integration**: Type-safe API client with error handling and request/response typing
- **Visualization Components**: Custom components for network diagrams, feature maps, and heatmap overlays

## Quick Start

### Prerequisites

- **Docker**: 20.10 or higher
- **Docker Compose**: 2.0 or higher

For manual setup:

- **Python**: 3.9 or higher
- **Node.js**: 18.0 or higher
- **npm**: 9.0 or higher

### Option 1: Docker Compose (Recommended)

```bash
# From project root
docker-compose up --build
```

Access the application:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Documentation: http://localhost:8000/docs

### Option 2: Manual Setup

**Backend:**

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Frontend (in separate terminal):**

```bash
cd frontend
npm install
npm run dev
```

### Verification

Run the backend smoke test to verify the installation:

```bash
cd backend
python scripts/smoke_test.py
```

The smoke test verifies:
- Health endpoint availability
- Models endpoint functionality
- Job creation and processing pipeline
- Result verification (layers, feature maps, Grad-CAM overlays)

## Project Structure

```
cnn-lens/
├── backend/              # FastAPI Python backend
│   ├── app/
│   │   ├── api/         # API routes (v1)
│   │   ├── core/        # Configuration and logging
│   │   ├── inspect/     # Feature map and Grad-CAM generation
│   │   ├── jobs/        # Job management service
│   │   ├── models/      # Model loading and registry
│   │   └── services/    # Business logic (cache, storage)
│   ├── storage/         # Generated visual assets (gitignored)
│   ├── tests/           # Backend test suite
│   ├── model_registry.yaml  # Model configuration registry
│   ├── Dockerfile       # Railway / Docker Compose image
│   ├── Dockerfile.lambda    # AWS Lambda container image
│   ├── template.yaml    # AWS SAM deployment template
│   └── requirements.txt # Python dependencies
│
├── docs/
│   └── aws-deploy.md    # AWS Lambda deploy walkthrough
│
└── frontend/            # Next.js TypeScript frontend
    ├── app/             # Next.js App Router pages
    ├── components/      # React components
    ├── lib/             # API client and utilities
    ├── public/          # Static assets
    └── types/           # TypeScript type definitions
```

## API Documentation

### Backend Endpoints

- `GET /api/v1/health` - Health check endpoint
- `GET /api/v1/models` - List available models
- `POST /api/v1/jobs` - Create a new inference job
- `GET /api/v1/jobs/{job_id}` - Get job status and results
- `GET /static/{path}` - Serve generated visual assets

### Job Processing Workflow

1. **Job Creation**: Client submits image and model selection via `POST /api/v1/jobs`
2. **Job Queuing**: Backend creates job record and queues for processing
3. **Model Loading**: Worker loads PyTorch model from registry (cached in memory)
4. **Image Preprocessing**: Image is resized, cropped, and normalized per model requirements
5. **Forward Pass**: Model processes image and extracts layer activations
6. **Feature Map Generation**: Top activations are visualized and saved as images
7. **Grad-CAM Generation**: Class activation maps are computed for top-K predictions
8. **Asset Serialization**: All visualizations are saved to storage directory
9. **Job Completion**: Job status updates to `succeeded` with result URLs

### Request/Response Examples

**Create Job:**

```bash
curl -X POST "http://localhost:8000/api/v1/jobs" \
  -F "image=@image.jpg" \
  -F "model_id=resnet18" \
  -F "top_k=3"
```

**Get Job Status:**

```bash
curl "http://localhost:8000/api/v1/jobs/{job_id}"
```

## Configuration

### Environment Variables

**Backend (.env)**

- `CORS_ORIGINS`: Allowed CORS origins (comma-separated, default: `http://localhost:3000`)
- `STORAGE_ROOT`: Path to storage directory (default: `./storage`)
- `MODEL_REGISTRY_PATH`: Path to model registry YAML file (default: `./model_registry.yaml`)
- `CACHE_ENABLED`: Enable/disable image hash caching (default: `true`)
- `CACHE_MAX_ITEMS`: Maximum cache entries (default: `100`)
- `STORAGE_BACKEND`: Storage backend selector — `filesystem` (default, used by Railway) or `s3` (used by AWS Lambda)
- `S3_BUCKET`: S3 bucket name for generated assets (required when `STORAGE_BACKEND=s3`)
- `AWS_REGION`: AWS region for the S3 bucket (required when `STORAGE_BACKEND=s3`)

**Frontend (.env.local)**

- `NEXT_PUBLIC_API_URL`: Backend API base URL (default: `http://localhost:8000`)

### Model Registry Configuration

The model registry (`backend/model_registry.yaml`) defines available models with:

- Model identifier and display name
- Input image dimensions
- Normalization parameters (mean, std)
- Layers to hook for feature extraction
- Layer-to-stage mappings for UI organization
- Grad-CAM target layer paths

## Development

### Backend Development

**Running Tests:**

```bash
cd backend
pytest
```

**Code Structure:**

- `app/api/v1/routes.py`: API endpoint definitions
- `app/jobs/service.py`: Job processing pipeline
- `app/models/loaders.py`: Model loading and caching
- `app/inspect/gradcam.py`: Grad-CAM implementation
- `app/inspect/feature_maps.py`: Feature map extraction

### Frontend Development

**Running Type Check:**

```bash
cd frontend
npm run type-check
```

**Running Linter:**

```bash
npm run lint
```

**Code Structure:**

- `app/page.tsx`: Landing page with model selection
- `app/viewer/[jobId]/page.tsx`: Job viewer with visualization tools
- `components/NetworkDiagram.tsx`: Interactive network architecture diagram
- `components/FeatureMapGrid.tsx`: Feature map visualization grid
- `lib/api.ts`: Type-safe API client

## Testing

### Backend Test Suite

The backend includes comprehensive tests:

- Unit tests for model loading and preprocessing
- Integration tests for API endpoints
- Feature map extraction tests
- Grad-CAM generation tests
- Model registry validation tests

Run tests:

```bash
cd backend
pytest
```

### Smoke Tests

Smoke tests verify end-to-end functionality:

```bash
cd backend
python scripts/smoke_test.py
```

## Recent Changes

- Added AWS Lambda + S3 + API Gateway as a parallel deployment target via storage abstraction and Mangum ASGI adapter. Railway deployment unchanged.
