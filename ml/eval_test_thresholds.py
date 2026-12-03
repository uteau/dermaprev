"""Evaluate a checkpoint on the TEST split using already-fitted thresholds.

This is the honest generalisation check: thresholds were fitted on validation,
and here we apply them unchanged to the held-out test set. If recall stays near
the target, the calibration generalises; if it collapses, the thresholds were
overfit to validation.

Run: ml/.venv/Scripts/python.exe ml/eval_test_thresholds.py --run exp_ce_sampler
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support

import train as T
import tune_thresholds as TT

ML_DIR = Path(__file__).resolve().parent


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    run_dir = ML_DIR / "experiments" / args.run
    thresholds = json.loads((run_dir / "thresholds.json").read_text())["thresholds"]

    probs, y = TT.collect_probs(run_dir, "test", device)
    pred = TT.predict_with_thresholds(probs, thresholds)

    prec, rec, f1, support = precision_recall_fscore_support(
        y, pred, labels=range(len(T.CLASSES)), average=None, zero_division=0)
    cm = confusion_matrix(y, pred, labels=range(len(T.CLASSES)))

    per_class = {
        cls: {
            "support": int(support[i]),
            "precision": round(float(prec[i]), 4),
            "recall": round(float(rec[i]), 4),
            "f1": round(float(f1[i]), 4),
        }
        for i, cls in enumerate(T.CLASSES)
    }
    high_risk_recall = {c: per_class[c]["recall"] for c in T.HIGH_RISK}
    summary = {
        "run": args.run,
        "split": "test",
        "decision_rule": "tuned_thresholds (fitted on val)",
        "thresholds": thresholds,
        "balanced_accuracy": round(float(np.mean(rec)), 4),
        "f1_macro": round(float(np.mean(f1)), 4),
        "recall_high_risk": high_risk_recall,
        "recall_high_risk_macro": round(float(np.mean(list(high_risk_recall.values()))), 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
    }
    (run_dir / "test_metrics_thresholds.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
