"""Regenerate dashboard sample outputs: cd backend && python -m scripts.generate_filter_previews."""

import json
from contextlib import ExitStack
from functools import partial
from pathlib import Path
from tempfile import TemporaryDirectory

import torch
from PIL import Image
from torch import nn
from torch.nn.functional import adaptive_avg_pool2d

from app.inspect.convolution import _response_stats, _save_sheet
from app.models.loaders import load_model, preprocess_image, remove_from_cache
from app.models.registry import get_model_config, list_models

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
PUBLIC = FRONTEND / "public"
PACKS = FRONTEND / "filter-preview-packs"


def render_model(model_id, photo, directory):
    model = load_model(model_id)
    image = preprocess_image(photo, model_id)
    normalization = get_model_config(model_id)["normalization"]
    mean = image.new_tensor(normalization["mean"]).view(3, 1, 1)
    std = image.new_tensor(normalization["std"]).view(3, 1, 1)
    crop = ((image[0] * std + mean) * 255).round().clamp(0, 255).byte()
    input_size = int(image.shape[-1])
    Image.fromarray(crop.permute(1, 2, 0).numpy()).save(
        PUBLIC / "filter-previews" / f"crop-{input_size}.webp", lossless=True
    )

    catalog = json.loads((PUBLIC / "filter-orders" / f"{model_id}.json").read_bytes())
    layers = catalog["layers"]
    sizes = []
    packed = bytearray()
    measurements = bytearray()
    sheet_path = directory / "responses.png"

    def capture(name, conv, inputs, output):
        index = len(sizes)
        layer = layers[index]
        if name != layer["name"] or output.shape[1] != layer["outputs"]:
            raise ValueError(f"{model_id} convolution {index} disagrees with its filter catalog")
        responses = output.detach()[0]
        height, width = responses.shape[-2:]
        sizes.append([height, width])
        peaks, areas = _response_stats(responses)
        for peak, area in zip(peaks, areas):
            measurements.extend((peak + 10, area))
        limit = 64 if index == 0 else 16
        tile_size = (min(height, limit), min(width, limit))
        if tile_size != (height, width):
            responses = adaptive_avg_pool2d(responses, tile_size)
        _save_sheet(responses.numpy(), sheet_path, directory)
        data = sheet_path.read_bytes()
        # Each record contains one independently decodable layer image.
        packed.extend(len(data).to_bytes(4, "big"))
        packed.extend(data)

    with torch.inference_mode(), ExitStack() as hooks:
        for name, module in model.named_modules():
            if isinstance(module, nn.Conv2d):
                hooks.enter_context(module.register_forward_hook(partial(capture, name)))
        model(image)
    if len(sizes) != len(layers):
        raise ValueError(f"Missing convolutions in {model_id}")
    (PACKS / f"{model_id}.pack").write_bytes(packed)
    (PUBLIC / "filter-previews" / "measurements" / f"{model_id}.bin").write_bytes(measurements)
    remove_from_cache(model_id)
    print(f"{model_id}: {len(sizes)} layers, {len(packed):,} bytes", flush=True)
    return {"inputSize": input_size, "outputSizes": sizes}


def main():
    PACKS.mkdir(exist_ok=True)
    (PUBLIC / "filter-previews" / "measurements").mkdir(parents=True, exist_ok=True)
    photo = (PUBLIC / "imgs" / "cat.png").read_bytes()
    index = {}
    with TemporaryDirectory() as temporary:
        for model in list_models():
            model_id = model["id"]
            index[model_id] = render_model(model_id, photo, Path(temporary))
    (FRONTEND / "lib" / "sample-filter-preview-index.json").write_text(
        json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
