"""Compare learned convolution weights with spatial templates across all connected inputs."""

from functools import lru_cache
from itertools import groupby
from math import comb

import numpy as np

# Cosine similarity compares all coefficients, including the DC component.
# Require a clear winner among distinct filter families before naming it.
MIN_SIMILARITY = 0.90
MIN_MARGIN = 0.05
MIN_VARIANT_MARGIN = 0.015

LABELS = {
    "sobel_x": ("Vertical edges · Sobel X-like", "Compares the left and right sides of a patch, giving the middle rows more weight. A strong response can mark a vertical edge."),
    "sobel_y": ("Horizontal edges · Sobel Y-like", "Compares the top and bottom of a patch, giving the middle columns more weight. A strong response can mark a horizontal edge."),
    "prewitt_x": ("Vertical edges · Prewitt X-like", "Compares left and right neighbors with equal weights across rows."),
    "prewitt_y": ("Horizontal edges · Prewitt Y-like", "Compares upper and lower neighbors with equal weights across columns."),
    "scharr_x": ("Vertical edges · Scharr X-like", "Compares left and right neighbors with a strong emphasis on the middle row."),
    "scharr_y": ("Horizontal edges · Scharr Y-like", "Compares upper and lower neighbors with a strong emphasis on the middle column."),
    "edge_x": ("Vertical edge pattern", "Responds to changes across left and right. Several vertical-edge references fit similarly well."),
    "edge_y": ("Horizontal edge pattern", "Responds to changes across top and bottom. Several horizontal-edge references fit similarly well."),
    "line_x": ("Horizontal line averaging", "Averages neighboring values along a horizontal line."),
    "line_y": ("Vertical line averaging", "Averages neighboring values along a vertical line."),
    "ridge_x": ("Vertical ridge pattern", "Contrasts a vertical band with the areas on either side."),
    "ridge_y": ("Horizontal ridge pattern", "Contrasts a horizontal band with the areas above and below."),
    "gradient_x": ("Vertical edges · Gaussian derivative", "Measures left-to-right change with smoothly varying Gaussian weights. This highlights vertical boundaries."),
    "gradient_y": ("Horizontal edges · Gaussian derivative", "Measures top-to-bottom change with smoothly varying Gaussian weights. This highlights horizontal boundaries."),
    "diagonal": ("Diagonal edges", "Responds when neighboring input values change along a diagonal."),
    "gaussian": ("Gaussian-like smoothing", "Blends neighboring values using a bell-shaped weight pattern. This smooths fine variations within the patch."),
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
    if size == 3:
        for name, cross_axis in (("prewitt", [1, 1, 1]), ("scharr", [3, 10, 3])):
            edge = np.outer(cross_axis, [-1, 0, 1])
            patterns.extend([(name + "_x", edge), (name + "_y", edge.T)])
        patterns.extend([
            ("laplacian", [[0, 1, 0], [1, -4, 1], [0, 1, 0]]),
            ("laplacian", [[1, 1, 1], [1, -8, 1], [1, 1, 1]]),
        ])
    if size % 2:
        line = np.zeros((size, size))
        line[size // 2, :] = 1
        ridge = np.outer(smooth, curvature)
        patterns.extend([("line_x", line), ("line_y", line.T), ("ridge_x", ridge), ("ridge_y", ridge.T)])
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

    patterns.sort(key=lambda entry: entry[0])
    names, weights = zip(*patterns)
    matrix = np.stack(weights).reshape(len(weights), -1)
    return names, matrix / np.linalg.norm(matrix, axis=1, keepdims=True)


# Derivatives along the same axis can be extremely similar. Name a specific
# operator only if its lead over the other variants is also measurable.
EDGE_FAMILY = {
    name + "_" + axis: "edge_" + axis
    for name in ("sobel", "prewitt", "scharr", "gradient") for axis in ("x", "y")
}


@lru_cache(maxsize=8)
def _template_ranges(size):
    names, _ = _reference_bank(size)
    offset = 0
    ranges = []
    for key, entries in groupby(names):
        end = offset + sum(1 for _ in entries)
        ranges.append((key, offset, end))
        offset = end
    return ranges


def _match_batch(weights, templates, ranges):
    """Score the signed best fit of one shared spatial shape across input planes."""
    count, channels, area = weights.shape
    weights = weights.astype(np.float64, copy=False)
    energy = np.einsum("fci,fci->f", weights, weights)
    if channels <= area:
        projections = (weights.reshape(-1, area) @ templates.T).reshape(count, channels, -1)
        fitted = np.einsum("fct,fct->ft", projections, projections)
    else:
        # q' (W' W) q equals sum_c (W_c . q)^2. Score the small spatial
        # Gram matrix once per output, even when it connects to hundreds of inputs.
        gram = weights.transpose(0, 2, 1) @ weights
        fitted = np.einsum("fit,ti->ft", gram @ templates.T, templates)
    scores = np.sqrt(np.clip(fitted / np.where(energy > 0, energy, 1)[:, None], 0, 1))

    # Compare the best fit per operator. Different rotations, signs and offsets
    # of the same operator are legitimate alternatives to the same explanation.
    per_operator = np.stack([scores[:, start:end].max(axis=1) for _, start, end in ranges], axis=1)
    matches = []
    for row, operator in enumerate(per_operator.argmax(axis=1)):
        key, start, end = ranges[operator]
        score = float(per_operator[row, operator])
        if score < MIN_SIMILARITY:
            matches.append(None)
            continue
        family = EDGE_FAMILY.get(key, key)
        rivals = [per_operator[row, i] for i, (name, _, _) in enumerate(ranges)
                  if EDGE_FAMILY.get(name, name) != family]
        if score - max(rivals, default=0) < MIN_MARGIN:
            matches.append(None)
            continue
        if key in EDGE_FAMILY:
            variants = [per_operator[row, i] for i, (name, _, _) in enumerate(ranges)
                        if name != key and EDGE_FAMILY.get(name) == family]
            if score - max(variants, default=0) < MIN_VARIANT_MARGIN:
                key = family
        best = start + int(scores[row, start:end].argmax())
        matches.append((key, templates[best], score))
    return matches


def match_spatial_patterns(kernels):
    """One physical reference template and its fit per filter, or None for uncertain fits."""
    count, channels, height, width = kernels.shape
    if height != width or height < 3:
        return [None] * count
    _, templates = _reference_bank(height)
    ranges = _template_ranges(height)
    area = height * width
    # Bound the largest projection temporary to roughly 4 MiB per batch.
    batch_size = max(1, min(64, 524288 // (min(channels, area) * len(templates))))
    matches = []
    for start in range(0, count, batch_size):
        rows = kernels[start:start + batch_size].reshape(-1, channels, area)
        matches.extend(_match_batch(rows, templates, ranges))
    return matches


def reference_guide():
    # The two generic direction labels summarize near-ties; they have no
    # separate template or coefficients of their own.
    return [{"label": label, "explanation": explanation}
            for key, (label, explanation) in LABELS.items() if key not in ("edge_x", "edge_y")]


REFERENCE_TEXT = dict(LABELS.values())
LEARNED_TEXT = {
    "Zero-weight filter": "Every learned weight is zero. Only the bias can contribute.",
    "Shared brightness pattern": "The three color planes emphasize a similar spatial pattern.",
    "Color-contrast pattern": "The color planes largely cancel when all normalized inputs change together.",
    "Mixed RGB pattern": "The weights combine shared brightness and color differences.",
    **{f"{color.title()}-weighted pattern": f"The {color} input carries most of the squared kernel weight."
       for color in ("red", "green", "blue")},
    "Center-weighted pattern": "At least 60% of the squared weight lies at the center of the patch.",
    "Local contrast pattern": "The spatial weights tend to cancel for uniform input and emphasize changes within the patch.",
    "Broad spatial weighting": "Most weight energy comes from the average weight across each input plane’s patch.",
    "Learned spatial mixture": "The filter weights neighboring feature values. Its weights have no clear reference match.",
}
OPERATION_TEXT = {
    "Pointwise channel scaling": "One weight scales a single connected input at each position.",
    "Pointwise channel mixing": "The filter scales each connected input channel at the same position and adds the products.",
}


def _learned_labels(kernels):
    count, channels, height, width = kernels.shape
    flat = kernels.reshape(count, channels, -1)
    energy = np.einsum("fci,fci->f", flat, flat)
    if height == width == 1:
        label = "Pointwise channel scaling" if channels == 1 else "Pointwise channel mixing"
        return ["Zero-weight filter" if amount == 0 else label for amount in energy]

    # The constant spatial basis has unit norm, so this ratio is the fraction
    # of squared weight explained by a spatially constant kernel in each plane.
    sums = flat.sum(axis=2)
    uniform = np.einsum("fc,fc->f", sums, sums) / (height * width)
    center = np.zeros(count)
    if height % 2 and width % 2:
        mid = kernels[:, :, height // 2, width // 2]
        center = np.einsum("fc,fc->f", mid, mid)
    labels = []
    for i, match in enumerate(match_spatial_patterns(kernels)):
        if match is not None:
            labels.append(LABELS[match[0]][0])
        elif energy[i] == 0:
            labels.append("Zero-weight filter")
        elif center[i] >= 0.60 * energy[i]:
            labels.append("Center-weighted pattern")
        elif uniform[i] <= 0.12 * energy[i]:
            labels.append("Local contrast pattern")
        elif uniform[i] >= 0.75 * energy[i]:
            labels.append("Broad spatial weighting")
        else:
            labels.append("Learned spatial mixture")
    return labels


def filter_groups(kernels, interpretations=None):
    """Partition every output index; explain the group without extrapolating from one example."""
    labels = ([item["label"] for item in interpretations] if interpretations is not None
              else _learned_labels(kernels))
    groups = {}
    for index, label in enumerate(labels):
        if label not in groups:
            if label in REFERENCE_TEXT:
                kind, explanation = "reference", REFERENCE_TEXT[label]
            elif label in OPERATION_TEXT:
                kind, explanation = "operation", OPERATION_TEXT[label]
            else:
                kind, explanation = "learned", LEARNED_TEXT[label]
            groups[label] = {"label": label, "explanation": explanation, "kind": kind, "filter_indices": []}
        groups[label]["filter_indices"].append(index)
    return list(groups.values())
