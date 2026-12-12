"""Keep enough of an executed convolution to inspect one connected input on demand."""

import base64
import hashlib
import io
import json
import os
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image

from app.inspect.filter_interpretation import _signed_pixels

PREVIEW_EDGE = 24
WEIGHT_POOL = ".channel-weights"


def _preview(values: torch.Tensor) -> torch.Tensor:
    size = tuple(min(n, PREVIEW_EDGE) for n in values.shape[-2:])
    return values if size == values.shape[-2:] else F.adaptive_avg_pool2d(values, size)


def _pad(values: torch.Tensor, padding, mode: str) -> torch.Tensor:
    if not any(padding):
        return values
    return F.pad(values, padding, mode="constant" if mode == "zeros" else mode)


def _link_weights(weights: torch.Tensor, path: Path, storage_dir: Path) -> None:
    # Every job links the same immutable array for a given set of pretrained weights.
    # Publish only complete files, so interrupted captures cannot poison the shared pool.
    pool = storage_dir / WEIGHT_POOL
    pool.mkdir(exist_ok=True)
    array = weights.detach().cpu().contiguous().numpy()
    digest = hashlib.sha256(memoryview(array).cast("B")).hexdigest()
    shape = "x".join(map(str, array.shape))
    shared = pool / f"{digest}-{shape}-{array.dtype.name}.npy"
    path.unlink(missing_ok=True)  # A job may be resuming after a worker restart.
    try:
        os.link(shared, path)
    except FileNotFoundError:
        np.save(path, array, allow_pickle=False)
        try:
            os.link(path, shared)
        except FileExistsError:
            path.unlink()
            os.link(shared, path)


def release_unused_weights(storage_dir: Path) -> None:
    # The queue consumer serializes capture, retention cleanup, and crash recovery.
    for path in (storage_dir / WEIGHT_POOL).glob("*.npy"):
        if path.stat().st_nlink == 1:
            path.unlink()


def save_channel_inputs(
    directory: Path, storage_dir: Path, layer_index: int, conv: torch.nn.Conv2d,
    source: torch.Tensor, output_shape: tuple[int, int], *, full_size: bool = False,
) -> None:
    """Record actual inputs or pooled patch terms, whichever is smaller per channel."""
    source = source.detach()[0].cpu()
    directory = directory / "channel-data" / str(layer_index)
    directory.mkdir(parents=True, exist_ok=True)
    _link_weights(conv.weight, directory / "weights.npy", storage_dir)
    h, w = output_shape
    kh, kw = conv.kernel_size
    sh, sw = conv.stride
    dh, dw = conv.dilation
    padding = conv._reversed_padding_repeated_twice
    tile = (min(h, PREVIEW_EDGE), min(w, PREVIEW_EDGE))
    input_pixels = source.shape[-2] * source.shape[-1]
    preview_pixels = min(source.shape[-2], PREVIEW_EDGE) * min(source.shape[-1], PREVIEW_EDGE)
    if (kh, kw) == (1, 1) and (sh, sw) == (1, 1) and not any(padding):
        # Spatial averaging commutes with a scalar channel weight.
        representation = "pointwise"
        preview = source if full_size else _preview(source)
        np.save(directory / "input.npy", preview.numpy(), allow_pickle=False)
    elif not full_size and tile[0] * tile[1] * kh * kw + preview_pixels < input_pixels:
        representation = "pooled_patches"
        np.save(directory / "input.npy", _preview(source).numpy(), allow_pickle=False)
        padded = _pad(source, padding, conv.padding_mode)
        # Average each kernel offset on the same output grid before weighting. By
        # linearity their weighted sum equals the pooled native channel contribution.
        patches = np.empty((source.shape[0], kh, kw, *tile), dtype=source.numpy().dtype)
        for y in range(kh):
            rows = slice(y * dh, y * dh + h * sh, sh)
            for x in range(kw):
                columns = slice(x * dw, x * dw + w * sw, sw)
                values = padded[:, rows, columns]
                patches[:, y, x] = _preview(values).numpy()
        np.save(directory / "patches.npy", patches, allow_pickle=False)
    else:
        representation = "native"
        np.save(directory / "input.npy", source.numpy(), allow_pickle=False)

    metadata = {
        "representation": representation, "full_size": full_size, "stride": [sh, sw], "dilation": [dh, dw],
        "padding": padding, "padding_mode": conv.padding_mode, "groups": conv.groups,
        "bias": conv.bias.detach().cpu().tolist() if conv.bias is not None else None,
    }
    (directory / "layer.json").write_text(json.dumps(metadata))


def _png_data(values: np.ndarray) -> str:
    stream = io.BytesIO()
    Image.fromarray(_signed_pixels(values)).save(stream, format="PNG")
    return "data:image/png;base64," + base64.b64encode(stream.getvalue()).decode("ascii")


def render_channel_step(directory: Path, layer_index: int, filter_index: int, channel_index: int) -> dict:
    directory = directory / "channel-data" / str(layer_index)
    info = json.loads((directory / "layer.json").read_text())
    weights = np.load(directory / "weights.npy", mmap_mode="r", allow_pickle=False)
    filters, connected = weights.shape[:2]
    if not (0 <= filter_index < filters and 0 <= channel_index < connected):
        raise IndexError("Channel or filter outside its convolution group")
    group = filter_index // (filters // info["groups"])
    input_channel = group * connected + channel_index
    inputs = np.load(directory / "input.npy", mmap_mode="r", allow_pickle=False)
    plane = inputs[input_channel]
    kernel = weights[filter_index, channel_index]
    if info["representation"] == "pointwise":
        contribution = plane * kernel[0, 0]
    elif info["representation"] == "pooled_patches":
        patches = np.load(directory / "patches.npy", mmap_mode="r", allow_pickle=False)
        contribution = np.einsum("yx,yxhw->hw", kernel, patches[input_channel])
    else:
        source = torch.from_numpy(plane.copy())[None, None]
        padded = _pad(source, info["padding"], info["padding_mode"])
        weighted = F.conv2d(
            padded, torch.from_numpy(kernel.copy())[None, None],
            stride=info["stride"], dilation=info["dilation"],
        )
        if not info["full_size"]:
            weighted = _preview(weighted)
            source = _preview(source)
        contribution = weighted[0, 0].numpy()
        plane = source[0, 0].numpy()
    return {
        "input_channel": input_channel,
        "input_png": _png_data(plane),
        "kernel_png": _png_data(kernel),
        "contribution_png": _png_data(contribution),
        "bias": info["bias"][filter_index] if info["bias"] is not None else 0.0,
    }
