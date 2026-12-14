"""Regression tests for the ordered filter atlas, polarity, and grouped input mapping."""

import base64
import io

import numpy as np
import pytest
import torch
from PIL import Image
from torch import nn

from app.inspect.channel_steps import render_channel_step
from app.inspect.convolution import _response_stats, capture_convolutions, summarize_layer


def test_uniform_peaks_and_localized_signs():
    outputs = torch.ones(5, 9, 9)
    outputs[0] *= -1
    outputs[2] *= 0
    outputs[3, 1, 1] = 3
    outputs[4, 8, 8] = -4
    regions, area = _response_stats(outputs)
    assert regions == [-10, 10, 0, 1, -9]
    assert area == [100, 100, 0, 1, 1]


def test_layer_takeaway_ranks_distinct_patterns_and_pools_all_raw_maps():
    layer = nn.Conv2d(4, 4, 1, groups=2)
    with torch.no_grad():
        layer.weight.zero_()
        layer.weight[:, 1] = -2
    outputs = torch.zeros(4, 3, 3)
    outputs[0].fill_(-2)
    outputs[1].fill_(3)
    outputs[2, 0, 0] = -18
    outputs[3, 1, 1] = 18
    patterns = [{"label": label, "explanation": label} for label in ["A", "A", "B", "C"]]
    takeaway = summarize_layer(1, "branch", layer, outputs, patterns, *_response_stats(outputs))
    first, second = takeaway["features"]
    # Channel 1 has the strongest average although channels 2 and 3 have larger peaks.
    assert (first["label"], first["filter_index"], first["mean_abs_response"]) == ("A", 1, 3)
    assert (second["label"], second["filter_index"], second["mean_abs_response"]) == ("B", 2, 2)
    assert first["strongest_input"] == 1 and second["strongest_input"] == 3
    assert (second["peak_region"], second["strong_area_percent"]) == (-1, 11)
    assert (takeaway["map_peak_region"], takeaway["map_strong_area_percent"]) == (1, 22)


def test_layer_takeaway_distinguishes_scalar_and_silent_layers():
    layer = nn.Conv2d(1, 2, 1)
    patterns = [{"label": "mixing", "explanation": "Mixes inputs."}] * 2
    outputs = torch.zeros(2, 1, 1)
    silent = summarize_layer(0, "gate", layer, outputs, patterns, *_response_stats(outputs))
    assert silent["features"] == []
    assert (silent["map_peak_region"], silent["map_strong_area_percent"]) == (0, 0)
    outputs[:, 0, 0] = torch.tensor([-7, 7])
    scalar = summarize_layer(0, "gate", layer, outputs, patterns, *_response_stats(outputs))
    assert len(scalar["features"]) == 1 and scalar["features"][0]["filter_index"] == 0
    assert scalar["features"][0]["peak_region"] == -10
    assert (scalar["map_peak_region"], scalar["map_strong_area_percent"]) == (10, 100)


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
        observed = []
        with capture_convolutions(
            model, image, {"mean": [0.5] * 3, "std": [0.25] * 3}, "demo", tmp_path,
            on_layer=lambda done, total, name, elapsed, takeaway: observed.append(takeaway),
        ) as capture:
            model(image)
    first, deep = capture["layers"]
    assert observed == [first["takeaway"], deep["takeaway"]]
    assert observed[0]["features"][0]["mean_abs_response"] == 2 / 16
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


def test_layer_guide_measures_all_connected_weights_and_covers_every_filter(tmp_path):
    stem = nn.Conv2d(3, 4, 3, padding=1, bias=False)
    grouped = nn.Conv2d(4, 4, 3, groups=2, padding=1, bias=False)
    depthwise = nn.Conv2d(4, 4, 3, groups=4, padding=1, bias=False)
    pointwise = nn.Conv2d(4, 3, 1, bias=False)
    model = nn.Sequential(stem, grouped, depthwise, pointwise)
    sobel = torch.tensor([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], dtype=torch.float32)
    gaussian = torch.tensor([[1, 2, 1], [2, 4, 2], [1, 2, 1]], dtype=torch.float32)
    image = torch.rand(1, 3, 7, 7, generator=torch.Generator().manual_seed(15))
    with torch.no_grad():
        stem.weight.copy_(gaussian)
        grouped.weight[0].copy_(sobel)
        # The strongest slice matches Sobel X exactly, but the second slice
        # accounts for almost half the energy and detects the opposite axis.
        grouped.weight[1, 0].copy_(sobel)
        grouped.weight[1, 1].copy_(0.95 * sobel.T)
        grouped.weight[2, 0].copy_(gaussian)
        grouped.weight[2, 1].copy_(-gaussian)
        grouped.weight[3].zero_()
        depthwise.weight.copy_(sobel.T)
        pointwise.weight.fill_(0.25)
        expected = model(image)
        with capture_convolutions(
            model, image, {"mean": [0] * 3, "std": [1] * 3}, "guide", tmp_path,
        ) as capture:
            assert torch.equal(model(image), expected)

    guide = {reference["label"] for reference in capture["reference_guide"]}
    by_layer = []
    for layer in capture["layers"]:
        by_filter = {}
        for group in layer["filter_groups"]:
            assert group["explanation"] and group["filter_indices"]
            if group["kind"] == "reference":
                assert group["label"] in guide
            for index in group["filter_indices"]:
                assert index not in by_filter
                by_filter[index] = group
        assert sorted(by_filter) == list(range(layer["output_channels"]))
        by_layer.append(by_filter)

    rgb, grouped_result, depth_result, point_result = by_layer
    assert all(group["kind"] == "reference" and "Gaussian" in group["label"] for group in rgb.values())
    assert grouped_result[0]["kind"] == "reference" and "Sobel X" in grouped_result[0]["label"]
    assert grouped_result[1]["kind"] != "reference"
    assert grouped_result[2]["kind"] == "reference" and "Gaussian" in grouped_result[2]["label"]
    assert grouped_result[3]["kind"] != "reference"
    assert all(group["kind"] == "reference" and "Sobel Y" in group["label"] for group in depth_result.values())
    assert all(group["kind"] == "operation" for group in point_result.values())


def preview_pixels(data_url):
    prefix, encoded = data_url.split(",", 1)
    assert prefix == "data:image/png;base64"
    with Image.open(io.BytesIO(base64.b64decode(encoded))) as preview:
        return np.array(preview)


@pytest.mark.parametrize("groups, local_channel, kernel, shape", [
    (2, 1, (2, 3), (7, 8)),       # Native grouped input.
    (4, 0, (2, 3), (7, 8)),       # Depthwise with two output filters per input.
    (2, 0, (2, 3), (115, 91)),    # Output patches averaged before weighting.
    (2, 1, (1, 1), (65, 49)),     # Pointwise projection of a pooled channel.
])
def test_channel_step_uses_real_grouped_input_and_excludes_bias(
    tmp_path, groups, local_channel, kernel, shape,
):
    stem = nn.Conv2d(3, 4, 1, bias=False)
    spatial = {} if kernel == (1, 1) else {
        "padding": (1, 2), "stride": (2, 1), "dilation": (1, 2), "padding_mode": "reflect",
    }
    conv = nn.Conv2d(4, 8, kernel, groups=groups, **spatial)
    model = nn.Sequential(stem, conv)
    generator = torch.Generator().manual_seed(71)
    image = torch.randn(1, 3, *shape, generator=generator)
    filter_index = 6
    absolute_channel = (filter_index // (8 // groups)) * (4 // groups) + local_channel
    with torch.no_grad():
        stem.weight.copy_(torch.arange(12).reshape_as(stem.weight) / 8 - 1)
        conv.weight.copy_(torch.arange(conv.weight.numel()).reshape_as(conv.weight) % 7 - 3)
        conv.bias.fill_(23)
        features = stem(image)
        # Isolate the expected contribution by running the actual grouped module with
        # all other inputs zero. This preserves its padding, stride and dilation.
        isolated = torch.zeros_like(features)
        isolated[:, absolute_channel] = features[:, absolute_channel]
        expected = conv(isolated)[0, filter_index] - conv.bias[filter_index]
        with capture_convolutions(model, image, {"mean": [0] * 3, "std": [1] * 3}, "job", tmp_path):
            model(image)

    step = render_channel_step(tmp_path / "job/convolution", 1, filter_index, local_channel)
    assert step["input_channel"] == absolute_channel
    assert step["bias"] == 23
    for key, values in [
        ("input_png", features[0, absolute_channel]),
        ("kernel_png", conv.weight[filter_index, local_channel]),
        ("contribution_png", expected),
    ]:
        preview_size = tuple(min(24, side) for side in values.shape)
        values = torch.nn.functional.adaptive_avg_pool2d(values[None], preview_size)[0]
        values = values.detach().numpy()
        expected_pixels = np.rint(127.5 * (1 + values / np.abs(values).max()))
        np.testing.assert_allclose(preview_pixels(step[key]), expected_pixels, atol=1)
