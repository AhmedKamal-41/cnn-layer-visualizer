"""Compare first-layer RGB weights with spatial reference filters."""

from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np
from PIL import Image

from app.inspect.filter_patterns import LABELS, match_spatial_patterns

if TYPE_CHECKING:
    import torch


def _signed_pixels(values):
    """Render each weight/response relative to zero using a shared RGB scale."""
    amplitude = np.abs(values).max()
    if amplitude == 0:
        return np.full(values.shape, 128, dtype=np.uint8)
    return np.rint(127.5 * (1 + values / amplitude)).clip(0, 255).astype(np.uint8)


def _describe_kernel(weights):
    """Return a cautious description and the fitted reference's RGB weights."""
    rgb = weights.reshape(3, -1).astype(np.float64)
    magnitude = np.linalg.norm(rgb)
    if magnitude == 0:
        return "Zero-weight filter", "All three input weight planes are zero.", None, None
    if weights.shape[1:] == (1, 1):
        return "Pointwise channel mixing", "This filter weights the three colors at each position and sums them.", None, None

    channel_energy = (rgb ** 2).sum(axis=1)
    strongest = int(channel_energy.argmax())
    strongest_name = ("red", "green", "blue")[strongest]
    fraction = channel_energy[strongest] / channel_energy.sum()
    # Decompose into the common RGB direction and its color-opponent complement.
    shared = np.linalg.norm(rgb.sum(axis=0))**2 / (3 * magnitude**2)
    if shared < 0.15:
        fallback = "Color-contrast pattern"
        detail = "Most weights cancel when all three normalized inputs change together."
    elif shared > 0.85:
        fallback = "Shared brightness pattern"
        detail = "The three color planes emphasize a similar spatial pattern."
    elif fraction > 0.70:
        fallback = f"{strongest_name.title()}-weighted pattern"
        detail = "One RGB input dominates this spatial pattern."
    else:
        fallback = "Mixed RGB pattern"
        detail = "This kernel combines shared brightness and color differences."
    explanation = (
        f"{detail} The {strongest_name} input carries {fraction:.0%} of this kernel's squared weight. "
        "Its spatial pattern has no clear reference match."
    )
    match = match_spatial_patterns(weights[None])[0]
    if match is None:
        return fallback, explanation, None, None

    reference, template, score = match
    label, description = LABELS[reference]
    mixing = rgb @ template
    if mixing.min() < -0.2 * abs(mixing).max() and mixing.max() > 0.2 * abs(mixing).max():
        description += " Opposing RGB weights make this response sensitive to color contrast."
    description += " The reference uses this filter's fitted RGB weights."
    fitted = (mixing[:, None] * template).reshape(weights.shape)
    return label, description, score, fitted


def save_filter_interpretations(
    conv: "torch.nn.Conv2d", input_tensor: "torch.Tensor", job_id: str, storage_dir: Path
) -> list[dict]:
    """Write one actual signed RGB kernel and, for clear matches, a reference response."""
    import torch
    import torch.nn.functional as F

    if conv.in_channels != 3 or conv.groups != 1:
        raise ValueError("Classical references require an ungrouped RGB input convolution")
    directory = storage_dir / job_id / "convolution" / "filters"
    directory.mkdir(parents=True, exist_ok=True)
    base_url = f"/static/{job_id}/convolution/filters"
    kernels = conv.weight.detach().float().cpu().numpy()
    records = []
    matches = []
    for index, weights in enumerate(kernels):
        label, explanation, score, fitted = _describe_kernel(weights)
        filename = f"kernel_{index}.png"
        Image.fromarray(_signed_pixels(weights.transpose(1, 2, 0))).save(directory / filename)
        records.append({
            "label": label,
            "explanation": explanation,
            "similarity": score,
            "kernel_url": f"{base_url}/{filename}",
            "reference_url": None,
        })
        if fitted is not None:
            matches.append((index, fitted))

    if matches:
        # Cross-correlate the reference weights with exactly the tensor the RGB
        # convolution saw, on the same output grid. Omit the learned bias.
        image = input_tensor.detach()
        padding = conv.padding
        if conv.padding_mode != "zeros":
            image = F.pad(image, conv._reversed_padding_repeated_twice, mode=conv.padding_mode)
            padding = 0
        indices, references = zip(*matches)
        bank = torch.as_tensor(np.stack(references), device=image.device, dtype=image.dtype)
        with torch.inference_mode():
            maps = F.conv2d(image, bank, stride=conv.stride, padding=padding, dilation=conv.dilation)
        for index, response in zip(indices, maps[0].float().cpu().numpy()):
            filename = f"reference_{index}.png"
            Image.fromarray(_signed_pixels(response)).save(directory / filename)
            records[index]["reference_url"] = f"{base_url}/{filename}"
    return records
