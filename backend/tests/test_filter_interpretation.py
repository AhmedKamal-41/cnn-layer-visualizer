"""Exact inputs for the RGB kernel interpretation and signed image previews."""

import numpy as np
import pytest
import torch
from PIL import Image

from app.inspect.filter_interpretation import _describe_kernel, save_filter_interpretations


SMOOTH = np.array([[1, 2, 1], [2, 4, 2], [1, 2, 1]], dtype=np.float32)
SOBEL_X = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], dtype=np.float32)
PREWITT_X = np.array([[-1, 0, 1]] * 3, dtype=np.float32)
SCHARR_X = np.array([[-3, 0, 3], [-10, 0, 10], [-3, 0, 3]], dtype=np.float32)


@pytest.mark.parametrize(("pattern", "expected"), [
    (SOBEL_X, "Sobel X"),
    (SOBEL_X.T, "Sobel Y"),
    (PREWITT_X, "Prewitt X"),
    (PREWITT_X.T, "Prewitt Y"),
    (SCHARR_X, "Scharr X"),
    (SCHARR_X.T, "Scharr Y"),
    (SMOOTH, "Gaussian"),
    (np.ones((3, 3)), "averaging"),
])
def test_classifies_exact_templates_and_preserves_signed_rgb_planes(pattern, expected):
    weights = np.stack([pattern, -0.5 * pattern, pattern * 0.05])
    label, explanation, score, fitted = _describe_kernel(weights)
    assert expected in label
    assert "color contrast" in explanation
    assert score == pytest.approx(1)
    np.testing.assert_allclose(fitted, weights, atol=1e-7)


def test_ambiguous_kernel_and_zero_kernel_receive_no_classical_name():
    # A different edge direction in each color plane cannot share a single template.
    weights = np.stack([SOBEL_X, SOBEL_X.T, np.zeros_like(SOBEL_X)])
    for kernel in (weights, np.zeros_like(weights)):
        _, _, score, fitted = _describe_kernel(kernel)
        assert score is None and fitted is None


def test_tied_edge_references_describe_direction_without_naming_a_specific_operator():
    edge = SOBEL_X / np.linalg.norm(SOBEL_X) + PREWITT_X / np.linalg.norm(PREWITT_X)
    weights = np.stack([edge, edge, edge])
    label, _, _, _ = _describe_kernel(weights)
    assert "vertical" in label.lower()
    assert all(name not in label for name in ("Sobel", "Prewitt", "Scharr"))


def test_weighted_color_contrast_does_not_become_grayscale():
    shape = np.array([[2, 8, -6], [7, -2, 1], [-9, 5, 4]])
    label, _, score, _ = _describe_kernel(np.stack([shape, -shape, 0 * shape]))
    assert label == "Color-contrast pattern"
    assert score is None


def test_saved_step_responses_distinguish_smoothing_from_edges(tmp_path):
    conv = torch.nn.Conv2d(3, 4, 3, stride=2, padding=1, padding_mode="replicate", bias=False)
    with torch.no_grad():
        patterns = np.stack((SOBEL_X, -SOBEL_X, SOBEL_X.T, SMOOTH))
        conv.weight.copy_(torch.from_numpy(patterns).unsqueeze(1).expand(-1, 3, -1, -1))
    image = torch.zeros(1, 3, 13, 13)
    image[:, :, :, 6:] = 1
    records = save_filter_interpretations(conv, image, "example", tmp_path)

    def preview(record, key):
        with Image.open(tmp_path / record[key].removeprefix("/static/")) as file:
            return np.array(file)

    rising, falling, horizontal, smoothed = [preview(r, "reference_url") for r in records]
    assert rising.shape == (7, 7)
    assert rising[3, 3] == 255 and falling[3, 3] == 0
    assert np.all(rising[:, :3] == 128) and np.all(rising[:, 4:] == 128)
    assert np.all(horizontal == 128)
    assert 128 < smoothed[3, 3] < smoothed[3, 4] == 255
    raw_kernel = preview(records[0], "kernel_url")
    assert raw_kernel.shape == (3, 3, 3)
    assert np.all(raw_kernel[1, 0] == 0)
    assert np.all(raw_kernel[1, 1] == 128)
    assert np.all(raw_kernel[1, 2] == 255)
