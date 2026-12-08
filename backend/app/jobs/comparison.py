"""A score-only second opinion, executed by the existing inference worker."""

from dataclasses import dataclass
from pathlib import Path

import torch
from pydantic import BaseModel

from app.inspect.gradcam import _get_imagenet_class_name
from app.jobs.models import JobStatus, PredictionClass
from app.models.loaders import load_model, preprocess_image


class Comparison(BaseModel):
    status: JobStatus = JobStatus.QUEUED
    model_id: str
    target_id: int
    target_score: float | None = None
    top_prediction: PredictionClass | None = None


@dataclass
class ComparisonTask:
    input_path: Path
    result: Comparison


def measure_prediction(task: ComparisonTask) -> tuple[float, PredictionClass]:
    result = task.result
    image = preprocess_image(task.input_path.read_bytes(), result.model_id)
    model = load_model(result.model_id)
    with torch.inference_mode():
        scores = model(image).softmax(dim=1)[0]
        top_id = int(scores.argmax())
        return float(scores[result.target_id]), PredictionClass(
            class_id=top_id, class_name=_get_imagenet_class_name(top_id), prob=float(scores[top_id])
        )
