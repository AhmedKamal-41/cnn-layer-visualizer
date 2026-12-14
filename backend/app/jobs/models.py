"""Job models for job records and status."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class JobStatus(str, Enum):
    """Job status enumeration."""

    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class JobResult(BaseModel):
    """Job result data (internal storage)."""

    prediction: Any = Field(default=None, description="Model prediction output")
    layers_metadata: List[Dict[str, Any]] = Field(default_factory=list, description="Metadata for each layer")
    assets_manifest: Dict[str, Any] = Field(default_factory=dict, description="URLs/paths to generated assets")
    timings: Dict[str, float] = Field(default_factory=dict, description="Timing information for different operations")


# New schema models for API response
class ModelInfo(BaseModel):
    """Model information."""
    id: str
    display_name: str


class InputInfo(BaseModel):
    """Input image information."""
    image_url: str


class PredictionClass(BaseModel):
    """Prediction class information."""
    class_id: int
    class_name: str
    prob: float


class PredictionInfo(BaseModel):
    """Prediction information."""
    topk: List[PredictionClass]


class ChannelInfo(BaseModel):
    """Channel information."""
    channel: int
    mean: float
    max: float
    image_url: str


class LayerShape(BaseModel):
    """Layer shape information."""
    c: int
    h: int
    w: int


class LayerInfo(BaseModel):
    """Layer information."""
    name: str
    stage: Optional[str] = Field(default=None, description="Canonical stage identifier (e.g., stage1, stage2)")
    shape: LayerShape
    top_channels: List[ChannelInfo]
    cam_target_path: Optional[str] = Field(default=None, description="PyTorch module path for Grad-CAM computation")


class CAMInfo(BaseModel):
    """Grad-CAM information (legacy single-layer format)."""
    class_id: int
    class_name: str
    prob: float
    overlay_url: str


class GradCAMOverlayInfo(BaseModel):
    """Grad-CAM overlay information for a specific layer."""
    layer: str
    url: str


class GradCAMClassInfo(BaseModel):
    """Grad-CAM information for a specific class across multiple layers."""
    class_id: int
    class_name: str
    prob: float
    overlays: List[GradCAMOverlayInfo]


class GradCAMInfo(BaseModel):
    """Multi-layer Grad-CAM information."""
    top_k: int
    classes: List[GradCAMClassInfo]
    layers: List[str]
    warnings: Optional[List[str]] = Field(default=None, description="Warnings for skipped layers")


class TimingsInfo(BaseModel):
    """Timing information in milliseconds."""
    preprocess_ms: float
    forward_ms: float
    serialize_ms: float
    total_ms: float


class FilterInterpretation(BaseModel):
    label: str
    explanation: str
    kernel_url: str
    reference_url: Optional[str] = None
    similarity: Optional[float] = None


class ChannelSheet(BaseModel):
    url: str
    columns: int
    rows: int
    tile_width: int
    tile_height: int


class FilterPattern(BaseModel):
    label: str
    explanation: str


class FilterGroup(FilterPattern):
    kind: Literal["reference", "learned", "operation"]
    filter_indices: list[int]


class LayerFeature(FilterPattern):
    filter_index: int
    mean_abs_response: float
    peak_region: int
    strong_area_percent: int
    strongest_input: int


class LayerTakeaway(BaseModel):
    layer_index: int
    name: str
    input_channels: int
    output_channels: int
    kernel_size: tuple[int, int]
    groups: int
    output_size: tuple[int, int]
    map_peak_region: int
    map_strong_area_percent: int
    features: list[LayerFeature]


class ConvolutionLayer(BaseModel):
    channel_steps: bool = False
    name: str
    input_channels: int
    output_channels: int
    groups: int
    kernel_size: tuple[int, int]
    output_size: tuple[int, int]
    peak_regions: list[int]
    strong_area_percent: Optional[list[int]] = None
    response_sheet: ChannelSheet
    kernel_sheet: Optional[ChannelSheet] = None
    kernel_inputs: Optional[list[int]] = None
    interpretations: Optional[list[FilterInterpretation]] = None
    filter_groups: Optional[list[FilterGroup]] = None
    takeaway: Optional[LayerTakeaway] = None


class ConvolutionInfo(BaseModel):
    input_url: str
    layers: list[ConvolutionLayer]
    reference_guide: Optional[list[FilterPattern]] = None


class JobResultResponse(BaseModel):
    """Job result response schema for SUCCEEDED jobs."""
    job_id: str
    status: JobStatus = Field(default=JobStatus.SUCCEEDED, description="Job status (always 'succeeded' for this response type)")
    stage: str = "complete"
    progress: int = 100
    created_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    model: ModelInfo
    input: InputInfo
    prediction: PredictionInfo
    layers: List[LayerInfo]
    convolution: Optional[ConvolutionInfo] = None
    cams: List[CAMInfo]
    gradcam: Optional[GradCAMInfo] = Field(default=None, description="Multi-layer Grad-CAM information")
    timings: TimingsInfo


class JobRecord(BaseModel):
    """Job record model."""

    job_id: str = Field(..., description="Unique job identifier (UUID)")
    model_id: str = Field(..., description="Model identifier from registry")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), description="Job creation timestamp")
    status: JobStatus = Field(..., description="Current job status")
    stage: str = "queued"
    expires_at: Optional[datetime] = None
    progress: int = Field(default=0, ge=0, le=100, description="Job progress percentage (0-100)")
    message: Optional[str] = Field(default=None, description="Optional status message")
    layer_takeaways: list[LayerTakeaway] = Field(default_factory=list)
    result: Optional[JobResult] = Field(default=None, description="Job result data (null until completion)")

    class Config:
        """Pydantic config."""
        use_enum_values = True

