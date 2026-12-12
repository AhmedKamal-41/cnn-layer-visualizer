"""Compare first-layer RGB weights with spatial reference filters."""

from functools import lru_cache
from math import comb
from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np
from PIL import Image

if TYPE_CHECKING:
    import torch


# Cosine similarity compares all coefficients, including the DC component.
# Require a clear winner among distinct filter families before naming it.
MIN_SIMILARITY = 0.90
MIN_MARGIN = 0.05

LABELS = {
    "sobel_x": ("Vertical edges · Sobel X-like", "Responds to changes across left and right."),
    "sobel_y": ("Horizontal edges · Sobel Y-like", "Responds to changes across top and bottom."),
    "gradient_x": ("Vertical edges · Gaussian derivative", "Responds to changes across left and right."),
    "gradient_y": ("Horizontal edges · Gaussian derivative", "Responds to changes across top and bottom."),
    "diagonal": ("Diagonal edges", "Responds to brightness or color transitions along a diagonal."),
    "gaussian": ("Gaussian-like smoothing", "Combines neighboring pixels with more weight near the center."),
    "average": ("Local averaging", "Combines neighboring pixels with similar weights across the patch."),
    "laplacian": ("Laplacian-like detail", "Contrasts the center of a patch with its surroundings."),
    "stripes": ("Oriented stripes · Gabor-like", "Alternating bands respond to repeating light and dark detail."),
}


def _binomial(order):
    return np.array([comb(order, i) for i in range(order + 1)], dtype=np.float64)


@lru_cache(maxsize=8)
def _reference_bank(size):
    """Unit-norm patterns on the actual kernel grid, including even patch sizes."""
    if size < 3:
        return (), np.empty((0, size * size))

    smooth = _binomial(size - 1)
    slope = np.convolve(_binomial(size - 2), [-1, 1])
    curvature = np.convolve(_binomial(size - 3), [1, -2, 1])
    gx = np.outer(smooth, slope)
    gy = gx.T
    patterns = [
        ("sobel_x", gx),
        ("sobel_y", gy),
        ("diagonal", gx + gy),
        ("diagonal", gx - gy),
        ("gaussian", np.outer(smooth, smooth)),
        ("average", np.ones_like(gx)),
        ("laplacian", np.outer(smooth, curvature) + np.outer(curvature, smooth)),
    ]
    if size >= 5:
        axis = np.arange(size) - (size - 1) / 2
        y, x = np.meshgrid(axis, axis, indexing="ij")
        # A learned edge can sit a pixel off-center or have a narrower envelope.
        # These are derivative-of-Gaussian and Gabor references on the same grid.
        for sigma in (0.8, 1.25, 1.8):
            for dx, dy in ((0, 0), (0, -1), (0, 1), (-1, 0), (1, 0)):
                xx, yy = x - dx, y - dy
                envelope = np.exp(-(xx**2 + yy**2) / (2 * sigma**2))
                patterns.extend([
                    ("gaussian", envelope),
                    ("gradient_x", envelope * xx),
                    ("gradient_y", envelope * yy),
                    ("diagonal", envelope * (xx - yy)),
                    ("diagonal", envelope * (xx + yy)),
                ])
                for angle in np.arange(12) * np.pi / 12:
                    coordinate = np.cos(angle) * xx + np.sin(angle) * yy
                    for cycles in (1.25, 1.75, 2.25, 2.75, 3.25):
                        wave = 2 * np.pi * cycles * coordinate / size
                        for phase in np.arange(4) * np.pi / 4:
                            patterns.append(("stripes", envelope * np.sin(wave + phase)))

    names, weights = zip(*patterns)
    matrix = np.stack(weights).reshape(len(weights), -1)
    return names, matrix / np.linalg.norm(matrix, axis=1, keepdims=True)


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
    if weights.shape[1] != weights.shape[2]:
        return fallback, explanation, None, None
    names, templates = _reference_bank(weights.shape[1])
    if not names:
        return fallback, explanation, None, None

    # Fit a signed gain for each RGB plane. A red–green opponent must retain
    # both planes: summing to grayscale would silently erase such a response.
    gains = rgb @ templates.T
    scores = np.linalg.norm(gains, axis=0) / magnitude
    winner = int(scores.argmax())
    reference = names[winner]
    # Sobel and a displaced derivative of a Gaussian can describe the same
    # direction. Compare their best score with the next distinct interpretation.
    same_family = {
        "sobel_x": {"sobel_x", "gradient_x"},
        "gradient_x": {"sobel_x", "gradient_x"},
        "sobel_y": {"sobel_y", "gradient_y"},
        "gradient_y": {"sobel_y", "gradient_y"},
    }.get(reference, {reference})
    score = float(min(scores[winner], 1.0))
    runner_up = max(s for s, name in zip(scores, names) if name not in same_family)
    if score < MIN_SIMILARITY or score - runner_up < MIN_MARGIN:
        return fallback, explanation, None, None

    label, description = LABELS[reference]
    mixing = gains[:, winner]
    if mixing.min() < -0.2 * abs(mixing).max() and mixing.max() > 0.2 * abs(mixing).max():
        description += " Opposing RGB weights make this response sensitive to color contrast."
    description += " The reference uses this filter's fitted RGB weights."
    fitted = (mixing[:, None] * templates[winner]).reshape(weights.shape)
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
