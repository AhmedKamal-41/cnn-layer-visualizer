"""Run a single inference and publish progress from the actual processing steps."""

import io
import time
from collections.abc import Callable
from pathlib import Path

import torch
from PIL import Image

from app.inspect.convolution import capture_convolutions
from app.inspect.feature_maps import save_feature_maps
from app.inspect.gradcam import (
    _get_imagenet_class_name,
    generate_gradcam_multilayer,
    generate_gradcam_topk,
)
from app.inspect.hooks import register_forward_hooks, remove_hooks
from app.jobs.models import JobResult
from app.models.layer_mapping import get_cam_target_path
from app.models.loaders import load_model, preprocess_image
from app.models.registry import get_model_config

# CAMs come from low-resolution activations. Bound the preview canvas while
# retaining the original bytes for inference, comparison, and the input view.
MAX_OVERLAY_EDGE = 1024


def run_inference(
    job_id: str,
    model_id: str,
    image_bytes: bytes,
    top_k: int,
    cam_layers: list[str],
    storage_dir: Path,
    on_progress: Callable[[str, int, str], None],
    on_takeaway: Callable[[dict], None] | None = None,
) -> JobResult:
    start = time.monotonic()
    config = get_model_config(model_id)
    if not config or not config.get("layers_to_hook"):
        raise ValueError(f"No layers configured for model '{model_id}'")
    layer_paths = config["layers_to_hook"]

    on_progress(
        "model", 5, f"Loading {config.get('display_name', model_id)} for inference."
    )
    model = load_model(model_id)
    model.eval()

    on_progress(
        "preprocess",
        15,
        "Preparing the image and normalizing its colors for the model.",
    )
    preprocess_start = time.monotonic()
    image_path = storage_dir / job_id / "input.png"
    image_path.parent.mkdir(parents=True, exist_ok=True)
    image_path.write_bytes(image_bytes)
    with Image.open(io.BytesIO(image_bytes)) as image:
        image.thumbnail((MAX_OVERLAY_EDGE, MAX_OVERLAY_EDGE), Image.Resampling.LANCZOS)
        original_image = image.convert("RGB")
    input_tensor = preprocess_image(image_bytes, model_id)
    preprocess_ms = (time.monotonic() - preprocess_start) * 1000

    on_progress(
        "prediction",
        25,
        "Running the image through the network and ranking its predicted classes.",
    )
    render_seconds = 0.0

    def report_conv(done: int, total: int, name: str, elapsed: float, takeaway: dict) -> None:
        nonlocal render_seconds
        publish_start = time.monotonic()
        if on_takeaway is not None:
            on_takeaway(takeaway)
        if done == 1 or done * 9 // total != (done - 1) * 9 // total:
            on_progress(
                "prediction", 25 + min(9, done * 9 // total),
                f"Recorded convolution {done} of {total} ({name}).",
            )
        render_seconds += elapsed + time.monotonic() - publish_start

    activations, handles = register_forward_hooks(model, layer_paths)
    try:
        with torch.no_grad(), capture_convolutions(
            model, input_tensor, config["normalization"], job_id, storage_dir, report_conv
        ) as convolution:
            forward_start = time.monotonic()
            probs = model(input_tensor).softmax(dim=1)[0]
            top_probs, top_indices = probs.topk(min(max(5, top_k), len(probs)))
            forward_ms = (time.monotonic() - forward_start - render_seconds) * 1000
    finally:
        remove_hooks(handles)
    predictions = [
        {
            "class_id": class_id,
            "class_name": _get_imagenet_class_name(class_id),
            "prob": prob,
        }
        for class_id, prob in zip(top_indices.tolist(), top_probs.tolist())
    ]

    on_progress(
        "features", 35, "Extracting feature maps from the captured layer activations."
    )
    layers = []
    feature_layers = [
        name
        for name in layer_paths
        if name in activations and activations[name].ndim == 4
    ]
    for number, name in enumerate(feature_layers, start=1):
        activation = activations.pop(name)
        _, channels, height, width = activation.shape
        manifest = save_feature_maps(activation, job_id, name, storage_dir, top_k=32)
        layers.append(
            {
                "name": name,
                "stage": config.get("layer_stages", {}).get(name),
                "shape": {"c": channels, "h": height, "w": width},
                "top_channels": [
                    {
                        "channel": item["channel_index"],
                        "mean": item["mean"],
                        "max": item["max"],
                        "image_url": f"/static/{item['file_path']}",
                    }
                    for item in manifest
                ],
                "cam_target_path": get_cam_target_path(name, model_id),
            }
        )
        on_progress(
            "features",
            35 + 27 * number // len(feature_layers),
            f"Saved feature maps for {name} (layer {number} of {len(feature_layers)}).",
        )
    activations.clear()

    heatmaps_start = time.monotonic()
    on_progress(
        "heatmaps",
        65,
        "Tracing which image regions contributed to the model’s predictions.",
    )

    def report_heatmap(done: int, total: int, name: str, class_name: str) -> None:
        on_progress(
            "heatmaps",
            65 + 25 * done // total,
            f"Processed {name} for {class_name} ({done} of {total} layer–class pairs).",
        )

    gradcam = generate_gradcam_multilayer(
        model,
        input_tensor,
        original_image,
        cam_layers,
        job_id,
        storage_dir,
        top_k=top_k,
        on_layer_done=report_heatmap,
    )
    # The legacy CAM field explains the last configured layer, even if the
    # caller requested another subset. Reuse its overlay when already available.
    target_layer = layer_paths[-1]
    cams = []
    for prediction in gradcam["classes"]:
        overlay = next(
            (item for item in prediction["overlays"] if item["layer"] == target_layer),
            None,
        )
        if overlay:
            cams.append(
                {
                    "class_id": prediction["class_id"],
                    "class_name": prediction["class_name"],
                    "prob": prediction["prob"],
                    "overlay_url": overlay["url"],
                }
            )
    if len(cams) != len(gradcam["classes"]):
        on_progress(
            "heatmaps", 92, f"Generating the final class overlays from {target_layer}."
        )
        legacy = generate_gradcam_topk(
            model,
            input_tensor,
            original_image,
            target_layer,
            job_id,
            storage_dir,
            top_k=top_k,
        )
        cams = [
            {
                "class_id": item["class_id"],
                "class_name": item["class_name"],
                "prob": item["prob"],
                "overlay_url": f"/static/{item['overlay_path']}",
            }
            for item in legacy
        ]

    on_progress(
        "saving", 97, "Saving the predictions, layer details, and heatmap results."
    )
    return JobResult(
        prediction={"topk": predictions},
        layers_metadata=layers,
        assets_manifest={
            "input_job_id": job_id, "cams": cams, "gradcam": gradcam, "convolution": convolution
        },
        timings={
            "preprocess_ms": preprocess_ms,
            "forward_ms": forward_ms,
            "serialize_ms": (time.monotonic() - heatmaps_start) * 1000,
            "total_ms": (time.monotonic() - start) * 1000,
        },
    )
