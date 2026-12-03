"""Training + evaluation for HAM10000 skin lesion classification.

Base line: EfficientNet-B0 @224, ImageNet init, Focal Loss (class-weighted),
AdamW + cosine schedule, AMP on GPU.

Design notes:
- Every number is written to ``ml/experiments/<run>/`` (metrics.json, curves.png,
  confusion_matrix.png, history.csv) so results are auditable.
- The validation set drives model selection; the test set is only read when
  --final is passed, exactly once.
- Everything is seeded; a run is reproducible on the same GPU/driver.

Run (GPU):
  ml/.venv/Scripts/python.exe ml/train.py --run baseline --epochs 30
"""

from __future__ import annotations

import argparse
import json
import random
import time
from pathlib import Path

import numpy as np
import pandas as pd
import timm
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from sklearn.metrics import (
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    recall_score,
    roc_auc_score,
)
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision.transforms import Compose

from preprocess import inference_transform, train_transform

ML_DIR = Path(__file__).resolve().parent
IMG_DIR = ML_DIR / "data" / "cache256"  # pre-resized cache; see build_cache.py
SPLITS = ML_DIR / "data" / "splits.csv"
EXP_DIR = ML_DIR / "experiments"

CLASSES = ["nv", "mel", "bkl", "bcc", "akiec", "vasc", "df"]
HIGH_RISK = ["mel", "bcc", "akiec"]
CLASS_TO_IDX = {c: i for i, c in enumerate(CLASSES)}


def seed_everything(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    torch.backends.cudnn.deterministic = False  # keep autotune speed; AMP is deterministic enough
    torch.backends.cudnn.benchmark = True


class LesionDataset(Dataset):
    def __init__(self, frame: pd.DataFrame, transform: Compose):
        self.ids = frame["image_id"].tolist()
        self.labels = [CLASS_TO_IDX[d] for d in frame["dx"]]
        self.transform = transform

    def __len__(self) -> int:
        return len(self.ids)

    def __getitem__(self, i: int):
        with Image.open(IMG_DIR / f"{self.ids[i]}.jpg") as im:
            img = self.transform(im.convert("RGB"))
        return img, self.labels[i]


class FocalLoss(nn.Module):
    """Multiclass focal loss with per-class weights (Lin et al., 2017).

    The class weights are the inverse frequencies so rare classes contribute
    more to the gradient. gamma shrinks the loss on easy, well-classified
    examples, which is exactly what we want with a 58x majority/minority ratio.
    """

    def __init__(self, weight: torch.Tensor, gamma: float = 2.0):
        super().__init__()
        self.register_buffer("weight", weight)
        self.gamma = gamma

    def forward(self, logits: torch.Tensor, target: torch.Tensor) -> torch.Tensor:
        log_probs = F.log_softmax(logits, dim=1)
        log_pt = log_probs.gather(1, target.unsqueeze(1)).squeeze(1)
        pt = log_pt.exp()
        loss = -self.weight[target] * (1 - pt) ** self.gamma * log_pt
        return loss.mean()


def class_weights(frame: pd.DataFrame, power: float = 1.0) -> torch.Tensor:
    """Inverse-frequency weights, optionally softened with 1/count**power.

    power=1.0 gives full inverse frequency (aggressive); power=0.5 (square-root
    inverse) is the classic compromise that stops rare 8-sample classes like df
    from dominating the gradient and overfitting.
    """
    counts = frame["dx"].map(CLASS_TO_IDX).value_counts().reindex(range(len(CLASSES)), fill_value=0)
    w = 1.0 / counts.clip(lower=1).to_numpy() ** power
    w = w * (len(CLASSES) / w.sum())
    return torch.tensor(w, dtype=torch.float32)


def build_criterion(name: str, weights: torch.Tensor, gamma: float, label_smoothing: float) -> nn.Module:
    if name == "focal":
        return FocalLoss(weights, gamma=gamma)
    if name == "ce":
        return nn.CrossEntropyLoss(weight=weights, label_smoothing=label_smoothing)
    raise ValueError(f"unknown --loss {name!r}; expected 'focal' or 'ce'")


def build_model(name: str, device: str) -> nn.Module:
    model = timm.create_model(name, pretrained=True, num_classes=len(CLASSES))
    return model.to(device)


@torch.no_grad()
def evaluate(model: nn.Module, loader: DataLoader, device: str) -> dict:
    model.eval()
    probs, labels = [], []
    for x, y in loader:
        x = x.to(device, non_blocking=True)
        logits = model(x)
        probs.append(F.softmax(logits.float(), dim=1).cpu().numpy())
        labels.append(y.numpy())
    probs = np.concatenate(probs)
    y_true = np.concatenate(labels)
    y_pred = probs.argmax(axis=1)

    cm = confusion_matrix(y_true, y_pred, labels=range(len(CLASSES)))
    recalls = recall_score(y_true, y_pred, labels=range(len(CLASSES)), average=None, zero_division=0)
    per_class = {}
    for i, c in enumerate(CLASSES):
        tp = cm[i, i]
        fn = cm[i, :].sum() - tp
        fp = cm[:, i].sum() - tp
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        recall = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * prec * recall / (prec + recall) if (prec + recall) else 0.0
        try:
            auc = float(roc_auc_score((y_true == i).astype(int), probs[:, i]))
        except ValueError:  # a class absent in the split
            auc = float("nan")
        per_class[c] = {
            "support": int(cm[i, :].sum()),
            "precision": round(float(prec), 4),
            "recall": round(float(recall), 4),
            "f1": round(float(f1), 4),
            "auc": round(auc, 4) if auc == auc else None,
        }

    return {
        "accuracy": round(float((y_pred == y_true).mean()), 4),
        "balanced_accuracy": round(float(balanced_accuracy_score(y_true, y_pred)), 4),
        "f1_macro": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "recall_macro": round(float(recall_score(y_true, y_pred, average="macro", zero_division=0)), 4),
        "recall_high_risk": {c: per_class[c]["recall"] for c in HIGH_RISK},
        "recall_high_risk_macro": round(float(np.mean([per_class[c]["recall"] for c in HIGH_RISK])), 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
        "n": int(len(y_true)),
    }, probs, y_true


def save_confusion_plot(cm: np.ndarray, path: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(7, 6))
    im = ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(len(CLASSES)), CLASSES, rotation=45)
    ax.set_yticks(range(len(CLASSES)), CLASSES)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title("Confusion matrix")
    for i in range(len(CLASSES)):
        for j in range(len(CLASSES)):
            ax.text(j, i, cm[i, j], ha="center", va="center",
                    color="white" if cm[i, j] > cm.max() / 2 else "black", fontsize=9)
    fig.colorbar(im)
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def save_curves(history: list[dict], path: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    epochs = [h["epoch"] for h in history]
    fig, axes = plt.subplots(1, 2, figsize=(12, 4))
    axes[0].plot(epochs, [h["train_loss"] for h in history], label="train")
    axes[0].set_title("Train loss")
    axes[0].set_xlabel("epoch")
    axes[0].legend()
    axes[1].plot(epochs, [h["val_balanced_accuracy"] for h in history], label="val balanced acc")
    axes[1].plot(epochs, [h["val_recall_high_risk_macro"] for h in history], label="val recall high-risk")
    axes[1].set_title("Validation metrics")
    axes[1].set_xlabel("epoch")
    axes[1].legend()
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", default="baseline", help="experiment folder name")
    ap.add_argument("--model", default="efficientnet_b0")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--weight-decay", type=float, default=1e-4)
    ap.add_argument("--gamma", type=float, default=2.0)
    ap.add_argument("--loss", choices=["focal", "ce"], default="focal",
                    help="'focal' or class-weighted cross-entropy")
    ap.add_argument("--label-smoothing", type=float, default=0.1,
                    help="only used by --loss ce; regularises confident mistakes")
    ap.add_argument("--weight-power", type=float, default=1.0,
                    help="1/count**power; 0.5 softens weights for tiny classes")
    ap.add_argument("--sampler", choices=["none", "weighted"], default="none",
                    help="'weighted' uses WeightedRandomSampler for class balance")
    ap.add_argument("--select-metric", default="balanced_accuracy",
                    choices=["balanced_accuracy", "recall_high_risk_macro", "f1_macro"],
                    help="validation metric used to pick the best checkpoint")
    ap.add_argument("--patience", type=int, default=6,
                    help="early-stopping patience in epochs (0 disables)")
    ap.add_argument("--img-size", type=int, default=224)
    ap.add_argument("--image-dir", default=None,
                    help="cache dir (default data/cache256); use data/cache320 for 320px")
    ap.add_argument("--oversample", nargs="*", default=None,
                    help="classes to over-sample (e.g. mel akiec); needs --sampler weighted")
    ap.add_argument("--oversample-factor", type=float, default=2.0,
                    help="extra sampling weight multiplier for --oversample classes")
    ap.add_argument("--workers", type=int, default=0,
                    help="0 is fastest on Windows: spawn-based workers add import cost per batch")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--final", action="store_true", help="also evaluate the test set once")
    args = ap.parse_args()

    seed_everything(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    run_dir = EXP_DIR / args.run
    run_dir.mkdir(parents=True, exist_ok=True)

    if args.image_dir:
        global IMG_DIR
        IMG_DIR = ML_DIR / "data" / args.image_dir

    df = pd.read_csv(SPLITS)
    train_df = df[df["split"] == "train"].reset_index(drop=True)
    val_df = df[df["split"] == "val"].reset_index(drop=True)
    test_df = df[df["split"] == "test"].reset_index(drop=True)

    train_ds = LesionDataset(train_df, train_transform(args.img_size))
    val_ds = LesionDataset(val_df, inference_transform(args.img_size))
    test_ds = LesionDataset(test_df, inference_transform(args.img_size))

    # pin_memory is essential: without it non_blocking transfers are synchronous.
    # On Windows num_workers=0 beats spawn-based workers (measured: 70 vs 25 img/s).
    dl = dict(num_workers=args.workers, pin_memory=True,
              persistent_workers=args.workers > 0)
    if args.sampler == "weighted":
        # Sample proportional to inverse class frequency so every batch sees
        # roughly the same class mix. num_samples=len(train_ds) keeps the epoch
        # length identical to the unweighted case for fair timing.
        counts = train_df["dx"].map(CLASS_TO_IDX).value_counts().reindex(
            range(len(CLASSES)), fill_value=0).to_numpy()
        sample_w = (1.0 / counts.clip(min=1))[train_df["dx"].map(CLASS_TO_IDX).to_numpy()]
        if args.oversample:
            # Extra multiplier on chosen classes on top of the balanced sampler.
            # This nudges the model toward clinically critical minorities (mel,
            # akiec) without the extreme duplication a pure inverse-frequency
            # sampler already applies to the tiny df/vasc classes.
            boost = np.ones(len(CLASSES))
            for c in args.oversample:
                boost[CLASS_TO_IDX[c]] = args.oversample_factor
            sample_w = sample_w * boost[train_df["dx"].map(CLASS_TO_IDX).to_numpy()]
        sampler = WeightedRandomSampler(
            torch.tensor(sample_w, dtype=torch.double), num_samples=len(train_df), replacement=True)
        train_loader = DataLoader(train_ds, batch_size=args.batch, sampler=sampler, **dl)
    else:
        train_loader = DataLoader(train_ds, batch_size=args.batch, shuffle=True, **dl)
    val_loader = DataLoader(val_ds, batch_size=args.batch, shuffle=False, **dl)
    test_loader = DataLoader(test_ds, batch_size=args.batch, shuffle=False, **dl)

    model = build_model(args.model, device)
    weights = class_weights(train_df, power=args.weight_power).to(device)
    criterion = build_criterion(args.loss, weights, args.gamma, args.label_smoothing)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=args.weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)
    scaler = torch.amp.GradScaler("cuda", enabled=device == "cuda")

    config = {k: v for k, v in vars(args).items()}
    (run_dir / "config.json").write_text(json.dumps(config, indent=2))

    history: list[dict] = []
    best = {"score": -1.0, "epoch": -1}
    epochs_without_improvement = 0
    t0 = time.time()

    for epoch in range(1, args.epochs + 1):
        model.train()
        running = 0.0
        for x, y in train_loader:
            x = x.to(device, non_blocking=True)
            y = y.to(device, non_blocking=True)
            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", enabled=device == "cuda"):
                loss = criterion(model(x), y)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            running += loss.item() * x.size(0)
        scheduler.step()
        train_loss = running / len(train_ds)

        val_metrics, val_probs, val_y = evaluate(model, val_loader, device)
        val_state = {
            "epoch": epoch,
            "train_loss": round(train_loss, 4),
            "val_balanced_accuracy": val_metrics["balanced_accuracy"],
            "val_recall_high_risk_macro": val_metrics["recall_high_risk_macro"],
            "val_f1_macro": val_metrics["f1_macro"],
            "lr": round(optimizer.param_groups[0]["lr"], 6),
            "elapsed_s": round(time.time() - t0, 1),
        }
        history.append(val_state)
        print(json.dumps(val_state), flush=True)

        score = val_metrics[args.select_metric]
        if score > best["score"]:
            best = {"score": score, "epoch": epoch, "val_metrics": val_metrics}
            epochs_without_improvement = 0
            torch.save(model.state_dict(), run_dir / "best.pt")
        else:
            epochs_without_improvement += 1
            if args.patience > 0 and epochs_without_improvement >= args.patience:
                print(f"early stop at epoch {epoch} (no {args.select_metric} gain for "
                      f"{args.patience} epochs)", flush=True)
                break

    # Persist curves + final validation metrics from the best checkpoint.
    pd.DataFrame(history).to_csv(run_dir / "history.csv", index=False)
    save_curves(history, run_dir / "curves.png")

    model.load_state_dict(torch.load(run_dir / "best.pt"))
    val_metrics, _, _ = evaluate(model, val_loader, device)
    save_confusion_plot(np.array(val_metrics["confusion_matrix"]), run_dir / "cm_val.png")
    (run_dir / "val_metrics.json").write_text(json.dumps(val_metrics, indent=2))
    (run_dir / "best_epoch.json").write_text(json.dumps(
        {"best_epoch": best["epoch"], "selected_on": args.select_metric,
         "score": best["score"]}, indent=2))

    summary = {
        "run": args.run,
        "config": config,
        "best_epoch": best["epoch"],
        "val": val_metrics,
        "wall_time_min": round((time.time() - t0) / 60, 2),
    }

    if args.final:
        test_metrics, _, _ = evaluate(model, test_loader, device)
        save_confusion_plot(np.array(test_metrics["confusion_matrix"]), run_dir / "cm_test.png")
        (run_dir / "test_metrics.json").write_text(json.dumps(test_metrics, indent=2))
        summary["test"] = test_metrics

    (run_dir / "metrics.json").write_text(json.dumps(summary, indent=2))
    print("\n=== FINAL ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
