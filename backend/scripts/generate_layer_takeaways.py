"""Regenerate dashboard layer takeaways: cd backend && python -m scripts.generate_layer_takeaways."""

import json
from contextlib import ExitStack
from functools import partial
from pathlib import Path

import torch
from torch import nn

from app.inspect.convolution import _response_stats, summarize_layer
from app.models.loaders import load_model, preprocess_image, remove_from_cache
from app.models.registry import list_models

PUBLIC = Path(__file__).resolve().parents[2] / "frontend" / "public"


def measure_model(model_id, photo):
    model = load_model(model_id)
    image = preprocess_image(photo, model_id)
    catalog = json.loads((PUBLIC / "filter-orders" / f"{model_id}.json").read_bytes())
    takeaways = []

    def measure(name, conv, inputs, output):
        index = len(takeaways)
        layer = catalog["layers"][index]
        if (name, conv.out_channels) != (layer["name"], layer["outputs"]):
            raise ValueError(f"Unexpected convolution at {model_id} layer {index}")
        responses = output.detach()[0]
        patterns = [catalog["patterns"][i] for i in layer["filterPatterns"]]
        peaks, areas = _response_stats(responses)
        takeaways.append(summarize_layer(index, name, conv, responses, patterns, peaks, areas))

    with torch.inference_mode(), ExitStack() as hooks:
        for name, module in model.named_modules():
            if isinstance(module, nn.Conv2d):
                hooks.enter_context(module.register_forward_hook(partial(measure, name)))
        model(image)
    if len(takeaways) != len(catalog["layers"]):
        raise ValueError(f"Missing convolutions in {model_id}")
    remove_from_cache(model_id)
    return {"model_id": model_id, "layers": takeaways}


def main():
    # Match the CPU reduction settings used for the published sample image measurements.
    torch.set_num_threads(2)
    destination = PUBLIC / "filter-previews" / "takeaways"
    destination.mkdir(exist_ok=True, parents=True)
    photo = (PUBLIC / "imgs" / "cat.png").read_bytes()
    for model in list_models():
        model_id = model["id"]
        data = measure_model(model_id, photo)
        (destination / f"{model_id}.json").write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8"
        )
        print(f"{model_id}: {len(data['layers'])} convolutions", flush=True)


if __name__ == "__main__":
    main()
