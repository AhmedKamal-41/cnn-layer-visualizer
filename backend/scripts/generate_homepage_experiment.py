"""Regenerate the static demo with: cd backend && python -m scripts.generate_homepage_experiment"""

import io
import json
import tempfile
from pathlib import Path

import torch
from PIL import Image
from torchvision import transforms
from torchvision.models import ResNet50_Weights

from app.inspect.gradcam import generate_gradcam
from app.models.loaders import load_model, preprocess_image
from app.models.registry import get_model_config

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
MODEL = "resnet50"
MASK_SIZE = 56
# Coordinates in the 224-pixel square the network actually receives.
REGIONS = {"face": (78, 42), "background": (3, 118)}


def as_png(image):
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def main():
    assets = FRONTEND / "public" / "imgs" / "mask-experiment"
    assets.mkdir(parents=True, exist_ok=True)
    size = get_model_config(MODEL)["input_size"]
    source = (FRONTEND / "public" / "imgs" / "cat.png").read_bytes()
    with Image.open(io.BytesIO(source)) as image:
        crop = transforms.CenterCrop(size)(transforms.Resize(size[0])(image.convert("RGB")))
    crop.save(assets / "original.webp", lossless=True)

    model = load_model(MODEL)
    baseline = preprocess_image(source, MODEL)
    assert torch.equal(baseline, preprocess_image(as_png(crop), MODEL))
    with torch.inference_mode():
        scores = model(baseline).softmax(dim=1)[0]
        target = int(scores.argmax())
        data = {
            "model": "ResNet-50",
            "weights": ResNet50_Weights.DEFAULT.name,
            "targetClass": ResNet50_Weights.DEFAULT.meta["categories"][target],
            "originalScore": scores[target].item(),
            "imageSize": crop.width,
            "maskSize": MASK_SIZE,
            "regions": {},
        }
        for name, (left, top) in REGIONS.items():
            edited = crop.copy()
            edited.paste((128, 128, 128), (left, top, left + MASK_SIZE, top + MASK_SIZE))
            result = model(preprocess_image(as_png(edited), MODEL)).softmax(dim=1)[0]
            data["regions"][name] = {"left": left, "top": top, "score": result[target].item()}

    with tempfile.TemporaryDirectory() as temp:
        paths = generate_gradcam(model, baseline, crop, "layer4", "demo", "last-layer", Path(temp))
        with Image.open(Path(temp) / paths["overlay_path"]) as overlay:
            overlay.save(assets / "overlay.webp", lossless=True)
    (FRONTEND / "lib" / "mask-experiment.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main()
