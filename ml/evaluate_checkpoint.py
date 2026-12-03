"""Re-evaluate a saved checkpoint on a split and write the standard reports.

Useful to regenerate metrics/plots after a training run whose reporting step
failed, without spending GPU time on training again.

Run: ml/.venv/Scripts/python.exe ml/evaluate_checkpoint.py --run exp_ce_sampler
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch.utils.data import DataLoader

import train as T
from preprocess import inference_transform

ML_DIR = Path(__file__).resolve().parent


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--split", choices=["val", "test"], default="val")
    ap.add_argument("--image-dir", default="cache256")
    args = ap.parse_args()

    T.IMG_DIR = ML_DIR / "data" / args.image_dir
    run_dir = ML_DIR / "experiments" / args.run
    ckpt = run_dir / "best.pt"
    if not ckpt.exists():
        raise SystemExit(f"no checkpoint at {ckpt}")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    df = pd.read_csv(T.SPLITS)
    frame = df[df["split"] == args.split].reset_index(drop=True)
    ds = T.LesionDataset(frame, inference_transform())
    loader = DataLoader(ds, batch_size=32, shuffle=False, pin_memory=True)

    model = T.build_model("efficientnet_b0", device)
    model.load_state_dict(torch.load(ckpt, map_location=device))
    metrics, _, _ = T.evaluate(model, loader, device)

    T.save_confusion_plot(np.array(metrics["confusion_matrix"]), run_dir / f"cm_{args.split}.png")
    (run_dir / f"{args.split}_metrics.json").write_text(json.dumps(metrics, indent=2))

    best = run_dir / "best_epoch.json"
    print(json.dumps({
        "run": args.run,
        "split": args.split,
        "best_epoch": json.loads(best.read_text()).get("best_epoch") if best.exists() else None,
        "balanced_accuracy": metrics["balanced_accuracy"],
        "f1_macro": metrics["f1_macro"],
        "recall_high_risk": metrics["recall_high_risk"],
        "recall_high_risk_macro": metrics["recall_high_risk_macro"],
        "per_class": metrics["per_class"],
    }, indent=2))


if __name__ == "__main__":
    main()
