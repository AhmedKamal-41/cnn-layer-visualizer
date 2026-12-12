"""Regression tests for the ordered filter atlas, polarity, and grouped input mapping."""

import numpy as np
import pytest
import torch
from PIL import Image
from torch import nn

from app.inspect.convolution import _peak_regions, capture_convolutions


def test_uniform_peaks_and_localized_signs():
    outputs = torch.ones(5, 9, 9)
    outputs[0] *= -1
    outputs[2] *= 0
    outputs[3, 1, 1] = 3
    outputs[4, 8, 8] = -4
    assert _peak_regions(outputs) == [-10, 10, 0, 1, -9]


def test_every_conv_and_channel_in_execution_order_with_real_grouped_kernels(tmp_path):
    model = nn.Sequential(
        nn.Conv2d(3, 4, 1, bias=False),
        nn.ReLU(inplace=True),
        nn.Conv2d(4, 36, 1, groups=2, bias=False),
    )
    image = torch.zeros((1, 3, 4, 4))
    image[0, 0, 1, 1] = -1
    image[0, 0, 2, 2] = 1
    with torch.no_grad():
        model[0].weight.zero_()
        model[0].weight[:, 0] = 1
        model[2].weight.zero_()
        model[2].weight[:, 1] = -0.25
        model[2].weight[0, 1] = 1
        with capture_convolutions(
            model, image, {"mean": [0.5] * 3, "std": [0.25] * 3}, "demo", tmp_path,
        ) as capture:
            model(image)
    first, deep = capture["layers"]
    assert [first["name"], deep["name"]] == ["0", "2"]
    assert len(first["interpretations"]) == 4
    assert deep["output_channels"] == 36
    assert deep["kernel_inputs"] == [1] * 18 + [3] * 18
    np.testing.assert_array_equal(
        np.asarray(Image.open(tmp_path / "demo/convolution/input.png"))[1, 1],
        [64, 128, 128],
    )
    # The first raw conv contains both signs even though ReLU mutates its output.
    first_pixels = np.asarray(Image.open(tmp_path / "demo/convolution/0-responses.png"))
    assert [int(first_pixels[i, i]) for i in range(3)] == [128, 1, 255]
    sheet = deep["response_sheet"]
    assert (sheet["rows"], sheet["columns"]) == (3, 16)
    pixels = np.asarray(Image.open(tmp_path / "demo/convolution/1-responses.png"))
    for channel in range(36):
        y, x = divmod(channel, 16)
        assert pixels[4*y+2, 4*x+2] == (255 if channel == 0 else 1)
        assert pixels[4*y+1, 4*x+1] == 128
    assert not any(m._forward_hooks for m in model)


def test_hooks_removed_if_forward_fails(tmp_path):
    model = nn.Conv2d(3, 4, 3)
    x = torch.zeros(1, 3, 1, 1)
    with pytest.raises(RuntimeError):
        with capture_convolutions(model, x, {"mean": [0] * 3, "std": [1] * 3}, "job", tmp_path):
            model(x)
    assert not model._forward_hooks
