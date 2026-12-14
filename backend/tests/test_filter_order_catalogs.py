import io
import json
from pathlib import Path

import pytest
import yaml
from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
CATALOGS = ROOT / "frontend" / "public" / "filter-orders"
REGISTRY = yaml.safe_load((ROOT / "backend" / "model_registry.yaml").read_text())["models"]


def load_catalog(model_id):
    return json.loads((CATALOGS / f"{model_id}.json").read_bytes())


def test_every_selectable_model_has_a_catalog():
    assert {p.stem for p in CATALOGS.glob("*.json")} == {model["id"] for model in REGISTRY}


@pytest.mark.parametrize("model_id", [model["id"] for model in REGISTRY])
def test_each_output_has_an_ordered_pattern_and_a_connected_input(model_id):
    catalog = load_catalog(model_id)
    assert catalog["modelId"] == model_id
    patterns = catalog["patterns"]
    assert all(p["label"] and p["explanation"] for p in patterns)
    assert catalog["layers"][0]["sourceLayers"] == [-1]
    for index, layer in enumerate(catalog["layers"]):
        outputs = layer["outputs"]
        assert outputs == len(layer["filterPatterns"]) == len(layer["strongestInputs"])
        assert all(0 <= pattern < len(patterns) for pattern in layer["filterPatterns"])
        sources = layer["sourceLayers"]
        assert sources and all(-1 <= parent < index for parent in sources)
        inputs_per_group = layer["inputs"] // layer["groups"]
        outputs_per_group = outputs // layer["groups"]
        for channel, strongest in enumerate(layer["strongestInputs"]):
            assert strongest // inputs_per_group == channel // outputs_per_group


def test_resnet18_preserves_repeated_patterns_and_real_shortcut_inputs():
    catalog = load_catalog("resnet18")
    layers = catalog["layers"]
    assert len(layers) == 20
    assert sum(layer["outputs"] for layer in layers) == 4800
    first_labels = [catalog["patterns"][i]["label"] for i in layers[0]["filterPatterns"][:3]]
    assert first_labels == ["Shared brightness pattern", "Shared brightness pattern", "Mixed RGB pattern"]
    assert layers[1]["name"] == "layer1.0.conv1"
    assert catalog["patterns"][layers[1]["filterPatterns"][2]]["label"] == "Vertical edges · Sobel X-like"

    by_name = {layer["name"]: layer for layer in layers}
    shortcut = by_name["layer2.0.downsample.0"]
    assert shortcut["sourceLayers"] == by_name["layer2.0.conv1"]["sourceLayers"]
    sources = by_name["layer2.1.conv1"]["sourceLayers"]
    assert {layers[i]["name"] for i in sources} == {"layer2.0.conv2", "layer2.0.downsample.0"}


@pytest.mark.parametrize("model_id", [model["id"] for model in REGISTRY])
def test_sample_preview_assets_cover_every_channel(model_id):
    frontend = ROOT / "frontend"
    public = frontend / "public" / "filter-previews"
    metadata = json.loads((frontend / "lib" / "sample-filter-preview-index.json").read_bytes())[model_id]
    layers = load_catalog(model_id)["layers"]
    assert len(metadata["outputSizes"]) == len(layers)
    with Image.open(public / f"crop-{metadata['inputSize']}.webp") as crop:
        assert crop.size == (metadata["inputSize"], metadata["inputSize"])
    measurements = (public / "measurements" / f"{model_id}.bin").read_bytes()
    assert len(measurements) == 2 * sum(layer["outputs"] for layer in layers)
    assert max(measurements[::2]) <= 20
    assert max(measurements[1::2]) <= 100

    with (frontend / "filter-preview-packs" / f"{model_id}.pack").open("rb") as packed:
        for index, layer in enumerate(layers):
            height, width = metadata["outputSizes"][index]
            limit = 64 if index == 0 else 16
            columns = min(16, layer["outputs"])
            rows = (layer["outputs"] + columns - 1) // columns
            size = int.from_bytes(packed.read(4), "big")
            with Image.open(io.BytesIO(packed.read(size))) as sheet:
                assert sheet.format == "PNG" and sheet.mode == "L"
                assert sheet.size == (columns * min(width, limit), rows * min(height, limit))
                sheet.verify()
        assert packed.read(1) == b""


@pytest.mark.parametrize("model_id", [model["id"] for model in REGISTRY])
def test_sample_takeaways_use_the_same_filters_and_image_as_the_previews(model_id):
    previews = CATALOGS.parent / "filter-previews"
    sample = json.loads((previews / "takeaways" / f"{model_id}.json").read_bytes())
    measurements = (previews / "measurements" / f"{model_id}.bin").read_bytes()
    catalog = load_catalog(model_id)
    assert sample["model_id"] == model_id and len(sample["layers"]) == len(catalog["layers"])
    offset = 0
    for i, (summary, layer) in enumerate(zip(sample["layers"], catalog["layers"])):
        assert (summary["layer_index"], summary["name"], summary["output_channels"]) == (i, layer["name"], layer["outputs"])
        features = summary["features"]
        assert len(features) <= 2 and len({item["label"] for item in features}) == len(features)
        assert features == sorted(features, key=lambda item: (-item["mean_abs_response"], item["filter_index"]))
        assert 0 <= summary["map_strong_area_percent"] <= 100
        assert 0 <= summary["map_peak_region"] <= 10 and bool(summary["map_peak_region"]) == bool(features)
        for item in features:
            channel = item["filter_index"]
            pattern = catalog["patterns"][layer["filterPatterns"][channel]]
            assert (item["label"], item["explanation"]) == (pattern["label"], pattern["explanation"])
            assert item["strongest_input"] == layer["strongestInputs"][channel]
            assert item["mean_abs_response"] > 0
            at = 2 * (offset + channel)
            assert [item["peak_region"] + 10, item["strong_area_percent"]] == list(measurements[at:at + 2])
        offset += layer["outputs"]
