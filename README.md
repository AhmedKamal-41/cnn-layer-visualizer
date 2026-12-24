<h1 align="center"><img src="frontend/app/icon.svg" width="38" height="38" align="middle" alt="" /> ConvLens</h1>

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

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [System architecture](#system-architecture)
  - [Railway services and storage](#railway-services)
  - [Job lifecycle and recovery](#job-lifecycle)
  - [Inside the inference pipeline](#inference-pipeline)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Deployment](#deployment)
  - [Railway (live site)](#railway-deployment)
  - [AWS Lambda deployment design](#aws-deployment)
- [Author](#author)

## 🎯 Overview <a id="overview"></a>

Upload a photo, choose a pretrained vision model, and inspect its prediction one layer at a time. ConvLens shows the classes the model considered, the patterns its channels responded to, and the regions that contributed to a particular class score.

On the kitten below, ResNet-50 ranked **tabby** first with a **25.1%** score. All three panels come from the same example.

| 1. Input image | 2. Grad-CAM heatmap | 3. Heatmap overlay |
| :---: | :---: | :---: |
| ![Square crop of the kitten seen by ResNet-50](frontend/public/imgs/mask-experiment/original.webp) | ![Grad-CAM map for the tabby class](frontend/public/imgs/mask-experiment/heatmap.webp) | ![Heatmap aligned with the kitten photo](frontend/public/imgs/mask-experiment/overlay.webp) |
| The model receives a 224 × 224 crop. | Warmer regions contribute more strongly to the tabby score. | The overlay locates those regions on the photo. |

## Screenshots <a id="screenshots"></a>

### Start an analysis

![ConvLens landing page with an annotated kitten and its predicted class](docs/screenshots/landing.webp)

The landing page previews a labeled prediction. **Try Demo** opens the upload form, where you choose a model and submit your own image.

### Inspect a completed prediction

![Completed ConvLens job with the network diagram and prediction viewer](docs/screenshots/viewer.webp)

Open a completed job to follow the image through the network. The diagram connects the input, the recorded stages, and the final prediction. Selecting a stage opens its feature maps.

![Layer explorer displaying the selected layer and its feature maps](docs/screenshots/layers.webp)

The convolution explorer follows the model’s image crop through any convolution and output filter. It displays the learned weights beside that filter’s signed response. For an RGB filter with a clear classical match, expand the comparison to see how the reference responds to the same image. The Grad-CAM view answers a separate question: which regions contributed to a selected class score?

### Compare model tradeoffs

![ConvLens scatter plot of model accuracy against CPU inference time](docs/screenshots/models.webp)

The comparison chart plots ImageNet accuracy against approximate CPU inference time. Bubble size represents parameter count. These benchmark values help you choose a model before uploading your image.

## ✨ Features <a id="features"></a>

- **Layer explorer.** Select a stage in the network diagram to inspect feature maps, channel responses, and activation shapes. Follow the Grad-CAM overlays across layers for the predicted class.
- **12 pretrained models across six families.** Choose from ResNet, MobileNet, EfficientNet, DenseNet, ConvNeXt, and ShuffleNet. The [model registry](backend/model_registry.yaml) defines each model's input, normalization, and layers to inspect.
- **Model comparison.** Explore how ResNet-50 and MobileNet V2 score the same kitten when its face or background is covered. For your own upload, request a second model's top prediction and its score for the original model's chosen class.
- **Resumable analyses.** The viewer shows progress as the worker loads the model, prepares the image, predicts classes, extracts feature maps, generates heatmaps, and saves results. You can close the tab and return using the job ID.
- **Recent jobs.** The browser keeps up to 20 recent job links in local storage. Anyone with the full link or ID can view that analysis. Results are available for 24 hours after completion.
- **Daily limit.** ConvLens allows 15 runs per IP address each day, resetting at midnight UTC. Visitors sharing a public IP share the allowance.

## 🛠️ Tech Stack <a id="tech-stack"></a>

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, Recharts | Uploads, layer viewer, progress reporting, and model comparison charts |
| API | Python 3.11, FastAPI, HTTPX | Public endpoints for jobs, status, and artifact retrieval |
| Computer vision | PyTorch, torchvision, Pillow, NumPy | Preprocessing, classification, feature extraction, and Grad-CAM |
| Persistence | SQLite and a mounted filesystem | Durable queue, job records, uploaded images, and generated visualizations |
| Infrastructure | Docker Compose, Railway, GitHub Actions | Local services, production hosting, and CI |

## 🏗️ System Architecture <a id="system-architecture"></a>

### Railway services and storage <a id="railway-services"></a>

```mermaid
flowchart TD
    A["Browser / Next.js viewer"] -->|"Upload or reopen a job"| B["Public FastAPI gateway"]
    B -->|"Private HTTP"| C["Inference worker"]
    C <-->|"Queue, progress, results"| D[("SQLite")]
    C -->|"Images and heatmaps"| E["Artifact directory"]
    D --- F["Persistent volume"]
    E --- F
```

The frontend calls the public gateway. The gateway forwards API requests and image reads over Railway's private network. The worker owns the queue and the artifacts, so it can keep processing after the browser closes.

### Job lifecycle and recovery <a id="job-lifecycle"></a>

```mermaid
sequenceDiagram
    participant B as Browser
    participant G as API gateway
    participant W as Private worker
    participant S as SQLite
    B->>G: Submit image and model
    G->>W: Forward upload
    W->>S: Save input and queued job
    W-->>G: Return job ID
    G-->>B: Open viewer by ID
    W->>S: Claim next job
    loop During inference
        W->>S: Record stage and progress
        opt Viewer is open
            B->>G: Request status by ID
            G->>W: Read job record
            W-->>G: Current progress
            G-->>B: Update viewer
        end
    end
    W->>S: Save completed result and artifact paths
```

The worker claims one queued task at a time. Progress follows actual operations, including each feature-map layer and each heatmap layer–class pair. Reopening a viewer reads the latest saved state. On restart, the worker can requeue interrupted work under its original job ID. After three interrupted attempts it marks the job failed. [Queue implementation](backend/app/jobs/store.py)

### Inside the inference pipeline <a id="inference-pipeline"></a>

```mermaid
flowchart TD
    A["Uploaded image"] --> B["Preprocess for the selected model"]
    B --> C["Forward pass with layer hooks"]
    C --> D["Rank ImageNet predictions"]
    C --> E["Capture intermediate activations"]
    E --> F["Rank channels and render feature maps"]
    C --> J["Save each convolution filter and response"]
    J --> I
    B --> G["Grad-CAM pass for selected classes and layers"]
    D --> G
    G --> H["Render class-specific heatmaps"]
    D --> I["Job result"]
    F --> I
    H --> I
```

| Viewer output | How the worker produces it |
| --- | --- |
| Class probabilities | Applies softmax to the model output and ranks the ImageNet labels. |
| Convolution explorer | Hooks capture each convolution’s output before later operations. The first layer shows each filter’s RGB weights and tests for a classical pattern. Deeper layers show the input-channel slice with the greatest weight energy and the response computed from all connected channels. |
| Feature maps | Hooks capture intermediate activations. Within each recorded layer, the worker ranks channels by their mean activation across spatial positions and saves up to 32 as images. |
| Grad-CAM overlays | The multi-layer Grad-CAM routine captures activations in one forward pass, then uses one backward pass per selected class to collect gradients across all target layers. It weights each layer’s activations with those gradients and overlays the resulting heatmap on the image. |
| Second-model score | On request, the worker processes the saved input with a second model. It reports that model's top class and the score it assigns to the first model's top class. |

[Inference pipeline](backend/app/jobs/pipeline.py) · [Multi-layer Grad-CAM](backend/app/inspect/gradcam.py) · [Second-model scoring](backend/app/jobs/comparison.py)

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

Each accepted upload counts once, including a cache hit that creates a new job ID. A comparison counts only when it queues a new prediction. Validation errors, capacity rejections, worker recovery, polling, and reopening results use no runs. Once the limit is reached, a new run returns HTTP 429 with `Retry-After` in seconds until midnight UTC.

The worker updates the daily counter and queues the job in one SQLite transaction. The gateway uses Railway’s `X-Real-IP` on Railway and the connection address elsewhere. It sets `X-Real-IP` on the private hop. Keep the worker started by `worker-start.sh` private, since it trusts this header. Standalone local servers ignore it.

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

### Railway (live site) <a id="railway-deployment"></a>

Railway runs the Next.js frontend, the public FastAPI gateway, and a private inference worker. The gateway reaches the worker through `CONVLENS_WORKER_URL=http://inference-worker.railway.internal:8000`. The worker mounts `/data` for the job database and generated images. Its [startup script](backend/worker-start.sh) initializes the volume directories and runs the application as `appuser`.

[GitHub Actions](.github/workflows/ci.yml) checks frontend types, lint, and the production build, runs the backend tests, then builds the Compose services and checks the API health endpoint.

### AWS Lambda deployment design <a id="aws-deployment"></a>

The earlier ConvLens deployment design used **Amazon API Gateway** to route frontend requests to **AWS Lambda**. The Lambda container packaged the FastAPI application, PyTorch, and model weights. Mangum adapted incoming requests for FastAPI. **Amazon S3** stored generated feature maps and Grad-CAM overlays for the viewer, and **Amazon CloudWatch** collected the function logs. The design specified AWS SAM for provisioning. [Original ConvLens deployment notes](https://github.com/AhmedKamal-41/cnn-layer-visualizer/blob/26960e0f2792bd0f761a00019b63b8702083f1c5/README.md#deployment)

The current release runs on Railway. Reproducing the AWS design from this checkout would require the Lambda handler and image definition, the SAM template, and an S3 storage implementation. To preserve the current viewer’s ability to reopen a running job, an AWS version would also need a durable job store and a worker that continues after the upload request returns.

## 👤 Author <a id="author"></a>

**Ahmed Ali** · [GitHub](https://github.com/AhmedKamal-41) · [MIT License](LICENSE)
