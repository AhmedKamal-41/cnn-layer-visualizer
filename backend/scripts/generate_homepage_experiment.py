"""Regenerate the static demo with: cd backend && python -m scripts.generate_homepage_experiment"""

import io
import json
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torchvision import transforms
from torchvision.models import MobileNet_V2_Weights, ResNet50_Weights

from app.inspect.gradcam import _compute_cam_for_class, _compute_cam_from_activations_gradients, apply_colormap
from app.models.loaders import load_model, preprocess_image
from app.models.registry import get_model_config

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
MODELS = {"resnet50": ResNet50_Weights.DEFAULT, "mobilenet_v2": MobileNet_V2_Weights.DEFAULT}
MASK_SIZE = 56
REGIONS = {"face": (78, 42), "background": (3, 118)}


def as_png(image):
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def main():
    assets = FRONTEND / "public" / "imgs" / "mask-experiment"
    assets.mkdir(parents=True, exist_ok=True)
    source = (FRONTEND / "public" / "imgs" / "cat.png").read_bytes()
    size = get_model_config("resnet50")["input_size"]
    with Image.open(io.BytesIO(source)) as image:
        crop = transforms.CenterCrop(size)(transforms.Resize(size[0])(image.convert("RGB")))
    crop.save(assets / "original.webp", lossless=True)
    variants = {"original": crop}
    for name, (left, top) in REGIONS.items():
        edited = crop.copy()
        edited.paste((128, 128, 128), (left, top, left + MASK_SIZE, top + MASK_SIZE))
        variants[name] = edited

    target = None
    data = {
        "imageSize": crop.width, "maskSize": MASK_SIZE,
        "regions": {key: {"left": x, "top": y} for key, (x, y) in REGIONS.items()},
        "models": {},
    }
    for model_id, weights in MODELS.items():
        model = load_model(model_id)
        config = get_model_config(model_id)
        layer = config["layers_to_hook"][-1]
        assert torch.equal(preprocess_image(source, model_id), preprocess_image(as_png(crop), model_id))
        categories = weights.meta["categories"]
        measurements = {}
        for variant, image in variants.items():
            tensor = preprocess_image(as_png(image), model_id)
            with torch.inference_mode():
                scores = model(tensor).softmax(dim=1)[0]
                top = int(scores.argmax())
                if target is None:
                    target = top
                    data["targetClass"] = categories[target]
                    data["targetId"] = target
                assert categories[target] == data["targetClass"]
            activations, gradients = _compute_cam_for_class(model, tensor, layer, target)
            cam = _compute_cam_from_activations_gradients(activations, gradients)
            resized = Image.fromarray(cam.numpy()).resize(image.size, Image.Resampling.BILINEAR)
            colors = Image.fromarray(apply_colormap(np.asarray(resized)))
            if model_id == "resnet50" and variant == "original":
                grid = Image.fromarray(apply_colormap(cam.numpy()))
                grid.save(assets / "heatmap-grid.webp", lossless=True)
            filename = "overlay.webp" if (model_id, variant) == ("resnet50", "original") else f"{model_id}-{variant}.webp"
            Image.blend(image, colors, 0.45).save(assets / filename, lossless=True)
            measurements[variant] = {
                "score": scores[target].item(), "topClass": categories[top], "overlay": filename,
            }
        data["models"][model_id] = {
            "name": config["display_name"], "weights": weights.name,
            "layer": layer, "variants": measurements,
        }
    (FRONTEND / "lib" / "mask-experiment.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main()
