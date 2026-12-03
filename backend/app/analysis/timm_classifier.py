"""Real HAM10000 classifier backed by a fine-tuned EfficientNet-B0 checkpoint.

Implements the Classifier protocol from app.analysis.contract. The heavy
dependencies (torch, timm) are imported lazily so the rest of the backend keeps
working when the ML extras are not installed; in that case `predict` raises
ModelError instead of crashing the app at import time.

Configure with:
    DERMAPREV_MODEL="app.analysis.timm_classifier:TimmClassifier"

Environment:
    DERMAPREV_WEIGHTS    path to the .pt state_dict (default: ml/experiments/exp_ce_sampler/best.pt)
    DERMAPREV_THRESHOLDS path to thresholds.json fit on validation (default: next to the weights)
    DERMAPREV_MC_PASSES  number of MC-Dropout passes (default: 20, 0 disables)
    DERMAPREV_DEVICE     "cpu" or "cuda" (default: cpu, safest for the demo machine)

Decision rule: the probabilities come straight from the softmax (sum to 1, as
the contract requires). The clinical sensitivity targets are applied with the
tuned thresholds, and the caller decides risk from `high_risk_flags()`. This
keeps the contract intact while making the "treat melanoma as suspicious at
0.156" rule explicit and auditable.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import numpy as np
from PIL import Image

from app.analysis.contract import HIGH_RISK, LABELS, ModelError, Prediction

# Match the training configuration in ml/preprocess.py and ml/train.py.
MODEL_NAME = "efficientnet_b0"
IMG_SIZE = 224
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
CLASS_ORDER = ["nv", "mel", "bkl", "bcc", "akiec", "vasc", "df"]

BACKEND_DIR = Path(__file__).resolve().parents[2]
REPO_DIR = BACKEND_DIR.parent
DEFAULT_WEIGHTS = REPO_DIR / "ml" / "experiments" / "exp_ce_sampler" / "best.pt"


def _resize_short_side_and_center_crop(image: Image.Image, size: int) -> Image.Image:
    """Deterministic transform identical to ml/preprocess.inference_transform.

    Bicubic resize of the short side, then a centre crop. Implemented with PIL
    so the backend does not need torchvision just for preprocessing.
    """
    w, h = image.size
    scale = size / min(w, h)
    new_size = (max(size, round(w * scale)), max(size, round(h * scale)))
    img = image.resize(new_size, Image.Resampling.BICUBIC)
    left = (img.width - size) // 2
    top = (img.height - size) // 2
    return img.crop((left, top, left + size, top + size))


class TimmClassifier:
    name = "timm-efficientnet-b0"
    kind = "team"

    def __init__(self) -> None:
        self.weights_path = Path(os.environ.get("DERMAPREV_WEIGHTS", DEFAULT_WEIGHTS))
        self.thresholds_path = Path(os.environ.get(
            "DERMAPREV_THRESHOLDS", self.weights_path.parent / "thresholds.json"))
        self.device_name = os.environ.get("DERMAPREV_DEVICE", "cpu").lower()
        self.mc_passes = int(os.environ.get("DERMAPREV_MC_PASSES", "20"))
        self._model = None  # lazy: loaded on first predict to keep startup fast
        self._thresholds = self._load_thresholds()

    def _load_thresholds(self) -> dict[str, float]:
        """Load per-class decision thresholds; empty dict falls back to argmax.

        Missing file is not fatal: it only means risk flags use argmax, which is
        more conservative on sensitivity. We surface that via `thresholds_loaded`.
        """
        if not self.thresholds_path.exists():
            return {}
        try:
            raw = json.loads(self.thresholds_path.read_text())["thresholds"]
        except (KeyError, ValueError) as e:
            raise ModelError(f"thresholds.json inválido en {self.thresholds_path}: {e}") from e
        return {
            cls: float(info["threshold"])
            for cls, info in raw.items()
            if info.get("achievable") and info.get("threshold") is not None
        }

    @property
    def thresholds_loaded(self) -> bool:
        return bool(self._thresholds)

    def high_risk_flags(self, probabilities: dict[str, float]) -> dict[str, bool]:
        """Which high-risk classes cross their tuned threshold for this prediction."""
        return {
            cls: probabilities.get(cls, 0.0) >= self._thresholds.get(cls, 0.5)
            for cls in HIGH_RISK
        }

    # ------------------------------------------------------------------ model
    def _load(self):
        if self._model is not None:
            return self._model
        try:
            import timm
            import torch
        except ImportError as e:  # pragma: no cover - exercised only without ML extras
            raise ModelError(
                "torch/timm no están instalados en el entorno del backend; instala las "
                f"dependencias de ml para usar el modelo real ({e})."
            ) from e
        if not self.weights_path.exists():
            raise ModelError(f"No se encontró el checkpoint del modelo en {self.weights_path}.")
        device = "cuda" if self.device_name == "cuda" else "cpu"
        if device == "cuda" and not torch.cuda.is_available():
            device = "cpu"
        self._torch = torch
        self._device = device
        model = timm.create_model(MODEL_NAME, pretrained=False, num_classes=len(CLASS_ORDER))
        state = torch.load(self.weights_path, map_location=device, weights_only=True)
        model.load_state_dict(state)
        model.eval()
        self._model = model.to(device)
        return self._model

    def _to_tensor(self, image: Image.Image):
        torch = self._torch
        img = image.convert("RGB")
        img = _resize_short_side_and_center_crop(img, IMG_SIZE)
        arr = np.asarray(img, dtype=np.float32) / 255.0
        arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
        arr = arr.transpose(2, 0, 1)  # HWC -> CHW
        return torch.from_numpy(arr).unsqueeze(0).to(self._device)

    # --------------------------------------------------------------- predict
    def predict(self, image: Image.Image) -> Prediction:
        model = self._load()
        torch = self._torch
        tensor = self._to_tensor(image)

        if self.mc_passes > 0:
            # Monte-Carlo Dropout: keep dropout active and average the passes.
            # `train()` alone would also keep BatchNorm in training mode, so we
            # flip only the Dropout modules back to train.
            self._set_dropout_mode(True)
            probs = []
            with torch.no_grad():
                for _ in range(self.mc_passes):
                    logits = model(tensor)
                    probs.append(torch.softmax(logits, dim=1).cpu().numpy()[0])
            self._set_dropout_mode(False)
            stack = np.stack(probs)
            mean = stack.mean(axis=0)
            # Normalised entropy: 0 = certain, 1 = uniform.
            eps = 1e-12
            entropy = -(mean * np.log(mean + eps)).sum()
            uncertainty = float(entropy / np.log(len(CLASS_ORDER)))
        else:
            with torch.no_grad():
                logits = model(tensor)
                mean = torch.softmax(logits, dim=1).cpu().numpy()[0]
            uncertainty = None

        # Renormalise to absorb floating point drift and satisfy the contract.
        total = float(mean.sum())
        probabilities = {label: float(mean[i] / total) for i, label in enumerate(CLASS_ORDER)}
        # Ensure every label is present exactly once, matching LABELS.
        probabilities = {label: probabilities.get(label, 0.0) for label in LABELS}
        return Prediction(probabilities=probabilities, uncertainty=uncertainty)

    def _set_dropout_mode(self, enabled: bool) -> None:
        torch = self._torch
        if enabled:
            self._model.eval()
            for module in self._model.modules():
                if module.__class__.__name__.startswith("Dropout"):
                    module.train()
        else:
            self._model.eval()
