"""Regenerate public filter-order data from the serving model loader.

From backend, run: python -m scripts.generate_filter_orders [model_id ...]
"""

import argparse
import json
from contextlib import ExitStack
from functools import partial
from pathlib import Path

import torch
from torchvision.models import get_model_weights

from app.inspect.filter_interpretation import _describe_kernel
from app.inspect.filter_patterns import filter_groups
from app.models.loaders import load_model, remove_from_cache
from app.models.registry import list_models
from scripts.convolution_sources import trace_convolution_sources

DESTINATION = Path(__file__).resolve().parents[2] / "frontend" / "public" / "filter-orders"


def channel_patterns(kernels, direct_rgb):
    """Use the same per-filter RGB descriptions and deeper-layer groups as the analysis."""
    if direct_rgb:
        return [_describe_kernel(kernel)[:2] for kernel in kernels]

    patterns = [None] * len(kernels)
    for group in filter_groups(kernels):
        for index in group["filter_indices"]:
            patterns[index] = (group["label"], group["explanation"])
    return patterns


def trace_catalog(model_id, size):
    model = load_model(model_id)
    sources = trace_convolution_sources(model)
    image = torch.zeros(1, 3, *size)
    labels = []
    indices = {}
    layers = []

    def record(name, conv, inputs, output):
        weights = conv.weight.detach()
        direct_rgb = not layers and conv.groups == 1 and inputs[0] is image
        filter_patterns = []
        for description in channel_patterns(weights.numpy(), direct_rgb):
            if description not in indices:
                indices[description] = len(labels)
                label, explanation = description
                labels.append({"label": label, "explanation": explanation})
            filter_patterns.append(indices[description])
        # Torch stores grouped weights relative to the beginning of their input group.
        strongest = weights.square().sum(dim=(2, 3)).argmax(dim=1)
        group = torch.arange(conv.out_channels) // (conv.out_channels // conv.groups)
        strongest_inputs = strongest + group * weights.shape[1]
        layers.append({
            "name": name,
            "sourceLayers": sources[name],
            "kernel": list(conv.kernel_size),
            "inputs": conv.in_channels,
            "outputs": conv.out_channels,
            "groups": conv.groups,
            "filterPatterns": filter_patterns,
            "strongestInputs": strongest_inputs.tolist(),
        })

    with torch.inference_mode(), ExitStack() as stack:
        for name, module in model.named_modules():
            if isinstance(module, torch.nn.Conv2d):
                stack.enter_context(module.register_forward_hook(partial(record, name)))
        model(image)
    if list(sources) != [layer["name"] for layer in layers]:
        raise ValueError(f"Convolution graph and forward pass disagree for {model_id}.")
    weights = get_model_weights(model_id).DEFAULT
    return {
        "modelId": model_id,
        "weights": str(weights),
        "weightsUrl": weights.url,
        "patterns": labels,
        "layers": layers,
    }


def main():
    models = {model["id"]: model["input_size"] for model in list_models()}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", metavar="model_id", nargs="*")
    args = parser.parse_args()
    if not models:
        parser.error("Model registry is empty.")
    for model_id in args.models:
        if model_id not in models:
            parser.error(f"Unknown model {model_id}.")
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for model_id in args.models or models:
        catalog = trace_catalog(model_id, models[model_id])
        data = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
        (DESTINATION / (model_id + ".json")).write_text(data + "\n", encoding="utf-8")
        remove_from_cache(model_id)
        print(f"{model_id}: {len(catalog['layers'])} convolutions", flush=True)


if __name__ == "__main__":
    main()
