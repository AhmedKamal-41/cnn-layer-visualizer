# 🔍 ConvLens

<div align="center">

**Follow a photo through a convolutional neural network and see what contributed to its prediction.**

[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[![FastAPI](https://img.shields.io/badge/FastAPI-API-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PyTorch](https://img.shields.io/badge/PyTorch-inference-EE4C2C?logo=pytorch&logoColor=white)](https://pytorch.org/)
[![CI](https://github.com/AhmedKamal-41/cnn-layer-visualizer/actions/workflows/ci.yml/badge.svg)](https://github.com/AhmedKamal-41/cnn-layer-visualizer/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[**Try your own image**](https://www.convlens.com/#get-started) · [See the walkthrough](https://www.convlens.com/#features) · [Compare models](https://www.convlens.com/models)

</div>

---

## 📋 Table of Contents

[Overview](#overview) · [Features](#features) · [Tech Stack](#tech-stack) · [System Architecture](#system-architecture) · [Getting Started](#getting-started) · [Configuration](#configuration) · [API Reference](#api-reference) · [Project Structure](#project-structure) · [Deployment](#deployment) · [Author](#author)

## 🎯 Overview <a id="overview"></a>

Upload a photo, choose a pretrained vision model, and inspect its prediction one layer at a time. ConvLens shows the classes the model considered, the patterns its channels responded to, and the regions that contributed to a particular class score.

On the kitten below, ResNet-50 ranked **tabby** first with a **25.1%** score. All three panels come from the same example.

| 1. Input image | 2. Grad-CAM heatmap | 3. Heatmap overlay |
| :---: | :---: | :---: |
| ![Square crop of the kitten seen by ResNet-50](frontend/public/imgs/mask-experiment/original.webp) | ![Grad-CAM map for the tabby class](frontend/public/imgs/mask-experiment/heatmap.webp) | ![Heatmap aligned with the kitten photo](frontend/public/imgs/mask-experiment/overlay.webp) |
| The model receives a 224 × 224 crop. | Warmer regions contribute more strongly to the tabby score. | The overlay locates those regions on the photo. |

## ✨ Features <a id="features"></a>

- **Layer explorer.** Select a stage in the network diagram to inspect feature maps, channel responses, and activation shapes. Follow the Grad-CAM overlays across layers for the predicted class.
- **12 pretrained models across six families.** Choose from ResNet, MobileNet, EfficientNet, DenseNet, ConvNeXt, and ShuffleNet. The [model registry](backend/model_registry.yaml) defines each model's input, normalization, and layers to inspect.
- **Model comparison.** Explore how ResNet-50 and MobileNet V2 score the same kitten when its face or background is covered. For your own upload, request a second model's top prediction and its score for the original model's chosen class.
- **Resumable analyses.** The viewer shows progress as the worker loads the model, prepares the image, predicts classes, extracts feature maps, generates heatmaps, and saves results. You can close the tab and return using the job ID.
- **Recent jobs.** The browser keeps up to 20 recent job links in local storage. Anyone with the full link or ID can view that analysis. Results are available for 24 hours after completion.

## 🛠️ Tech Stack <a id="tech-stack"></a>

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, Recharts | Uploads, layer viewer, progress reporting, and model comparison charts |
| API | Python 3.11, FastAPI, HTTPX | Public endpoints for jobs, status, and artifact retrieval |
| Computer vision | PyTorch, torchvision, Pillow, NumPy | Preprocessing, classification, feature extraction, and Grad-CAM |
| Persistence | SQLite and a mounted filesystem | Durable queue, job records, uploaded images, and generated visualizations |
| Infrastructure | Docker Compose, Railway, GitHub Actions | Local services, production hosting, and CI |

## 🏗️ System Architecture <a id="system-architecture"></a>

```mermaid
flowchart TD
    A["Browser / Next.js viewer"] -->|"Upload or reopen a job"| B["Public FastAPI gateway"]
    B -->|"Private HTTP"| C["Inference worker"]
    C <-->|"Queue, progress, results"| D[("SQLite")]
    C -->|"Images and heatmaps"| E["Artifact directory"]
    D --- F["Persistent volume"]
    E --- F
```

The worker records the upload before returning a job ID. A single consumer claims queued work and runs the model. During the forward pass, hooks capture intermediate activations for the feature maps. Grad-CAM then uses gradients for the target class to weight the activations at selected layers.

The viewer polls the API while the job is active and retrieves the saved images once it finishes. Queued work survives a restart, and the worker retries interrupted inference under the same ID.

## 🚀 Getting Started <a id="getting-started"></a>

Install Docker with the Compose plugin. From a terminal, run:

```bash
git clone https://github.com/AhmedKamal-41/cnn-layer-visualizer.git
cd cnn-layer-visualizer
docker compose build
docker compose up -d
```

1. Open [ConvLens locally](http://localhost:3000/#get-started), choose **ResNet-18**, and upload a photo. You can use the [sample kitten](frontend/public/imgs/cat.png).
2. Open a layer in the completed viewer to see its feature maps and heatmap. The first run for a model may take longer while torchvision downloads its weights.
3. Open **Menu → Recent jobs** to return to the same analysis.

To check the API or follow the worker while a job runs:

```bash
curl http://localhost:8000/api/v1/health
docker compose logs -f inference-worker
```

For development without Docker, run the backend and frontend in separate terminals from the repository root.

| Service | Setup | Start |
| --- | --- | --- |
| Backend (Python 3.11, active virtual environment) | `cd backend && python -m pip install -r requirements.txt` | `python -m uvicorn app.main:app --reload --port 8000` |
| Frontend (Node.js 20) | `cd frontend && npm install` | `npm run dev` |

Run `python -m pytest tests` from `backend/` for the backend suite. From `frontend/`, run `npm run type-check`, `npm run lint`, and `npm run build`.

## ⚙️ Configuration <a id="configuration"></a>

The supplied [Compose file](docker-compose.yml) configures the three services. These settings are useful when running them separately.

| Variable | Set on | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Frontend at build time | Public API origin. Compose uses `http://localhost:8000`. |
| `CONVLENS_WORKER_URL` | Gateway | Private worker origin. Leaving it unset runs the endpoints and worker together for local development. |
| `CORS_ORIGINS` | Gateway | Allowed frontend origins, e.g. `["http://localhost:3000"]`. |
| `STORAGE_DIR` | Worker | Job artifact directory. Compose uses `/data/artifacts`. |
| `JOB_DB_PATH` | Worker | SQLite database outside the served artifact directory. Compose uses `/data/state/jobs.sqlite3`. |
| `TORCH_HOME` / `MODEL_CACHE_MAX` | Worker | Directory for downloaded weights and maximum number of models held in memory, respectively. |

## 📚 API Reference <a id="api-reference"></a>

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | Check worker readiness through the gateway. |
| GET | `/api/v1/models` · `/api/v1/models/{model_id}` | List registered models or inspect one model's configuration. |
| POST | `/api/v1/jobs` | Submit a multipart `image` and `model_id`. Optional fields include `top_k` and `cam_layers`. |
| GET | `/api/v1/jobs/{job_id}` | Read progress or retrieve predictions, layer metadata, timings, and artifact URLs. |
| POST / GET | `/api/v1/jobs/{job_id}/comparison` | Request a second model's prediction for a completed job or read its status and result. |
| GET | `/static/{path}` | Fetch an image using an artifact URL from the result. |

Submit the bundled photo to the local API from the repository root:

```bash
curl -F 'image=@frontend/public/imgs/cat.png' -F 'model_id=resnet18' \
  http://localhost:8000/api/v1/jobs
```

Copy the returned `job_id` into **Menu → Recent jobs → Job ID** to open the viewer.

## 📁 Project Structure <a id="project-structure"></a>

| Path | Contents |
| --- | --- |
| [frontend/app/](frontend/app/) | Landing page, models dashboard, recent jobs, and job viewer routes |
| [frontend/components/](frontend/components/) | Network diagram, feature maps, heatmaps, comparison panels, and progress UI |
| [backend/app/api/v1/](backend/app/api/v1/) | Upload validation, model endpoints, job lookup, and comparison routes |
| [backend/app/jobs/](backend/app/jobs/) | Queue, restart recovery, analysis pipeline, and second-model scoring |
| [backend/app/inspect/](backend/app/inspect/) | Activation hooks, feature-map rendering, and Grad-CAM implementation |
| [backend/tests/](backend/tests/) | API, inference, gateway, and worker recovery tests |
| [docker-compose.yml](docker-compose.yml) | Local frontend, gateway, worker, and persistent volume |

## ☁️ Deployment <a id="deployment"></a>

Railway runs the Next.js frontend, the public FastAPI gateway, and a private inference worker. The gateway reaches the worker through `CONVLENS_WORKER_URL=http://inference-worker.railway.internal:8000`. The worker mounts `/data` for the job database and generated images. Its [startup script](backend/worker-start.sh) initializes the volume directories and runs the application as `appuser`.

[GitHub Actions](.github/workflows/ci.yml) checks frontend types, lint, and the production build, runs the backend tests, then builds the Compose services and checks the API health endpoint.

## 👤 Author <a id="author"></a>

**Ahmed Ali** · [GitHub](https://github.com/AhmedKamal-41) · [MIT License](LICENSE)
