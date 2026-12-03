"""Calibrate decision thresholds on the validation set to hit clinical recalls.

Argmax is the wrong decision rule for a screening tool: it maximises accuracy,
not sensitivity to cancer. Here we search, for each high-risk class, the
probability threshold that meets a target recall while keeping precision
as high as possible. The thresholds are fitted ONLY on validation and are the
artifact the backend should apply at inference time.

Run: ml/.venv/Scripts/python.exe ml/tune_thresholds.py --run exp_ce_sampler
Outputs: ml/experiments/<run>/thresholds.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
from torch.utils.data import DataLoader

import train as T
from preprocess import inference_transform

ML_DIR = Path(__file__).resolve().parent
TARGETS = {"mel": 0.80, "bcc": 0.70, "akiec": 0.65}


def collect_probs(run_dir: Path, split: str, device: str) -> tuple[np.ndarray, np.ndarray]:
    df = pd.read_csv(T.SPLITS)
    frame = df[df["split"] == split].reset_index(drop=True)
    ds = T.LesionDataset(frame, inference_transform())
    loader = DataLoader(ds, batch_size=32, shuffle=False, pin_memory=True)
    model = T.build_model("efficientnet_b0", device)
    model.load_state_dict(torch.load(run_dir / "best.pt", map_location=device))
    metrics, probs, y = T.evaluate(model, loader, device)
    return probs, y


def threshold_for_class(probs: np.ndarray, y: np.ndarray, cls: str, target: float) -> dict:
    """Lowest threshold whose recall on `cls` reaches `target`.

    A class is predicted when its probability is above the threshold. We scan
    thresholds downward from 0.99; the first one that meets the recall target
    gives the best precision among the satisfying set (higher thresholds come
    first and have higher precision).
    """
    i = T.CLASS_TO_IDX[cls]
    y_true = (y == i).astype(int)
    p = probs[:, i]
    candidates = np.unique(np.round(p, 4))[::-1]
    chosen = None
    for t in candidates:
        y_pred = (p >= t).astype(int)
        tp = int((y_pred & y_true).sum())
        recall = tp / max(int(y_true.sum()), 1)
        if recall >= target:
            chosen = (float(t), recall)
            break
    if chosen is None:  # target unreachable at any threshold
        return {"threshold": None, "target_recall": target, "achievable": False}
    t, recall = chosen
    y_pred = (p >= t).astype(int)
    tp = int((y_pred & y_true).sum())
    fp = int((y_pred & (1 - y_true)).sum())
    precision = tp / max(tp + fp, 1)
    return {
        "threshold": round(t, 4),
        "target_recall": target,
        "achievable": True,
        "val_recall": round(float(recall), 4),
        "val_precision": round(float(precision), 4),
        "val_support": int(y_true.sum()),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    run_dir = ML_DIR / "experiments" / args.run
    probs, y = collect_probs(run_dir, "val", device)

    thresholds = {cls: threshold_for_class(probs, y, cls, tgt) for cls, tgt in TARGETS.items()}

    # Overall effect of applying the tuned thresholds with the remaining classes
    # decided by argmax among the non-high-risk labels.
    apply_thresholds(probs, y, thresholds)
    report = {
        "run": args.run,
        "fitted_on": "val",
        "targets": TARGETS,
        "thresholds": thresholds,
    }
    (run_dir / "thresholds.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


def predict_with_thresholds(probs: np.ndarray, thresholds: dict) -> np.ndarray:
    """Decision rule: a high-risk class fires when its prob >= its tuned threshold.

    Among all firing high-risk classes we pick the one with the highest
    probability. If none fires, fall back to argmax over all classes. This is
    what the backend uses so the clinical recall targets hold in production.
    """
    n, k = probs.shape
    pred = probs.argmax(axis=1)
    fired = np.zeros((n, k), dtype=bool)
    for cls, info in thresholds.items():
        if info.get("achievable") and info.get("threshold") is not None:
            fired[:, T.CLASS_TO_IDX[cls]] = probs[:, T.CLASS_TO_IDX[cls]] >= info["threshold"]
    masked = np.where(fired, probs, -1.0)
    best_fired = masked.argmax(axis=1)
    has_fire = fired.any(axis=1)
    pred[has_fire] = best_fired[has_fire]
    return pred


def apply_thresholds(probs: np.ndarray, y: np.ndarray, thresholds: dict) -> None:
    pred = predict_with_thresholds(probs, thresholds)
    prec, rec, f1, _ = precision_recall_fscore_support(
        y, pred, labels=range(len(T.CLASSES)), average=None, zero_division=0)
    cm = confusion_matrix(y, pred, labels=range(len(T.CLASSES)))
    ba = float(np.mean(rec))
    print(f"\n--- with tuned thresholds (val) | balanced accuracy={ba:.4f} ---")
    for idx, cls in enumerate(T.CLASSES):
        print(f" {cls:<6} precision={prec[idx]:.3f} recall={rec[idx]:.3f} f1={f1[idx]:.3f} "
              f"support={int(cm[idx, :].sum())}")


if __name__ == "__main__":
    main()
