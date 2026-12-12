"""Render the actual Conv2d outputs during the prediction pass."""

from collections.abc import Callable
from contextlib import contextmanager
from functools import partial
from pathlib import Path
from time import monotonic

import numpy as np
import torch
from PIL import Image
from torch import nn
from torch.nn.functional import adaptive_avg_pool2d

from app.inspect.channel_steps import save_channel_inputs
from app.inspect.filter_interpretation import save_filter_interpretations
from app.inspect.filter_patterns import filter_groups, reference_guide


def _save_sheet(tiles: np.ndarray, path: Path, storage_dir: Path) -> dict:
    """Pack signed, individually scaled channel previews in filter order."""
    count, height, width = tiles.shape
    columns = min(16, count)
    rows = (count + columns - 1) // columns
    full = np.full((rows * columns, height, width), 128, dtype=np.uint8)
    peak = np.abs(tiles).max(axis=(1, 2), keepdims=True)
    full[:count] = np.rint(128 + 127 * (tiles / np.where(peak > 0, peak, 1)))
    mosaic = full.reshape(rows, columns, height, width).transpose(0, 2, 1, 3)
    Image.fromarray(mosaic.reshape(rows * height, columns * width)).save(path, compress_level=1)
    return {
        "url": f"/static/{path.relative_to(storage_dir).as_posix()}",
        "rows": rows, "columns": columns, "tile_height": height, "tile_width": width,
    }


def _response_stats(output: torch.Tensor) -> tuple[list[int], list[int]]:
    channels, height, width = output.shape
    flat = output.reshape(channels, -1)
    magnitudes = flat.abs()
    maximum, peak = magnitudes.max(dim=1, keepdim=True)
    # Assign by pixel centers so a 1x1 or single-axis response lies in the middle band.
    row = ((2 * (peak // width) + 1) * 3) // (2 * height)
    col = ((2 * (peak % width) + 1) * 3) // (2 * width)
    region = 1 + row * 3 + col
    low, high = torch.aminmax(flat, dim=1, keepdim=True)
    region = torch.where(low == high, 10, region)
    sign = flat.gather(1, peak).sign().to(torch.int64)
    strong = (maximum > 0) & (magnitudes >= maximum * 0.5)
    area_percent = (strong.sum(dim=1) * 100 / (height * width)).round().int()
    return (region * sign).flatten().tolist(), area_percent.tolist()


@contextmanager
def capture_convolutions(
    model: nn.Module, input_tensor: torch.Tensor, normalization: dict, job_id: str,
    storage_dir: Path, on_layer: Callable[[int, int, str, float], None] | None = None,
):
    """Write previews immediately to keep at most one convolution's outputs in memory."""
    directory = storage_dir / job_id / "convolution"
    directory.mkdir(parents=True, exist_ok=True)
    mean = input_tensor.new_tensor(normalization["mean"]).view(3, 1, 1)
    std = input_tensor.new_tensor(normalization["std"]).view(3, 1, 1)
    crop = (input_tensor[0] * std + mean).mul(255).round().clamp(0, 255).byte()
    Image.fromarray(crop.permute(1, 2, 0).cpu().numpy()).save(directory / "input.png")
    layers = []

    def record(name, conv, inputs, output):
        started = monotonic()
        layer_index = len(layers)
        responses = output.detach()[0]
        height, width = responses.shape[-2:]
        first_rgb = layer_index == 0 and conv.groups == 1 and inputs[0] is input_tensor
        # Retain the first layer at native resolution. Later previews are bounded while
        # peak locations are always measured on the original, full-resolution tensor.
        tile_size = (height, width) if first_rgb else (min(height, 32), min(width, 32))
        preview = responses
        if tile_size != (height, width):
            preview = adaptive_avg_pool2d(responses, tile_size)
        peak_regions, strong_area = _response_stats(responses)
        save_channel_inputs(directory, storage_dir, layer_index, conv, inputs[0], (height, width), full_size=first_rgb)
        metadata = {
            "name": name,
            "channel_steps": True,
            "input_channels": conv.in_channels,
            "output_channels": conv.out_channels,
            "groups": conv.groups,
            "kernel_size": list(conv.kernel_size),
            "output_size": [height, width],
            "peak_regions": peak_regions,
            "strong_area_percent": strong_area,
            "response_sheet": _save_sheet(
                preview.cpu().numpy(), directory / f"{layer_index}-responses.png", storage_dir
            ),
        }
        weights = conv.weight.detach()
        if first_rgb:
            metadata["interpretations"] = save_filter_interpretations(
                conv, input_tensor, job_id, storage_dir
            )
        else:
            strongest = weights.square().sum(dim=(2, 3)).argmax(dim=1)
            outputs = torch.arange(conv.out_channels, device=weights.device)
            slices = weights[outputs, strongest]
            group = outputs // (conv.out_channels // conv.groups)
            metadata["kernel_inputs"] = (strongest + group * weights.shape[1]).tolist()
            metadata["kernel_sheet"] = _save_sheet(
                slices.cpu().numpy(), directory / f"{layer_index}-weights.png", storage_dir
            )
        metadata["filter_groups"] = filter_groups(weights.cpu().numpy(), metadata.get("interpretations"))
        layers.append(metadata)
        if on_layer is not None:
            on_layer(len(layers), len(handles), name, monotonic() - started)

    handles = []
    try:
        for name, layer in model.named_modules():
            if isinstance(layer, nn.Conv2d):
                handles.append(layer.register_forward_hook(partial(record, name)))
        yield {"input_url": f"/static/{job_id}/convolution/input.png", "layers": layers, "reference_guide": reference_guide()}
    finally:
        for handle in handles:
            handle.remove()
