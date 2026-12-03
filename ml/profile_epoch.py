"""Profile one training epoch: augmentation cost vs GPU cost vs metric overhead.

Run: ml/.venv/Scripts/python.exe ml/profile_epoch.py
"""

from __future__ import annotations

import time
from pathlib import Path

import numpy as np
import pandas as pd
import timm
import torch
import torch.nn.functional as F
from torch.utils.data import DataLoader

from preprocess import train_transform
from train import LesionDataset

ML_DIR = Path(__file__).resolve().parent
SPLITS = ML_DIR / "data" / "splits.csv"


def main() -> None:
    df = pd.read_csv(SPLITS)
    train_df = df[df["split"] == "train"].reset_index(drop=True)
    n = len(train_df)
    ds = LesionDataset(train_df, train_transform())

    # 1) Pure augmentation throughput, single process.
    sample = train_df["image_id"].head(512).tolist()
    from PIL import Image
    t = time.perf_counter()
    for i in sample:
        with Image.open(ML_DIR / "data" / "cache256" / f"{i}.jpg") as im:
            ds.transform(im.convert("RGB"))
    aug = (time.perf_counter() - t) / 512
    print(f"augment+decode: {aug*1000:.2f} ms/img -> {1/aug:.0f} img/s", flush=True)

    # 2) DataLoader iteration only (no model).
    loader = DataLoader(ds, batch_size=32, shuffle=True, num_workers=0)
    t = time.perf_counter()
    seen = 0
    for x, y in loader:
        seen += x.size(0)
        if seen >= 1024:
            break
    load_s = time.perf_counter() - t
    print(f"loader (first 1024): {load_s:.2f}s -> {seen/load_s:.0f} img/s", flush=True)

    # 3) GPU forward+backward throughput.
    model = timm.create_model("efficientnet_b0", pretrained=False, num_classes=7).cuda()
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3)
    xb = torch.randn(32, 3, 224, 224, device="cuda")
    yb = torch.randint(0, 7, (32,), device="cuda")
    scaler = torch.amp.GradScaler("cuda")
    for _ in range(3):
        opt.zero_grad(set_to_none=True)
        with torch.amp.autocast("cuda"):
            loss = F.cross_entropy(model(xb), yb)
        scaler.scale(loss).backward(); scaler.step(opt); scaler.update()
    torch.cuda.synchronize(); t = time.perf_counter()
    for _ in range(12):
        opt.zero_grad(set_to_none=True)
        with torch.amp.autocast("cuda"):
            loss = F.cross_entropy(model(xb), yb)
        scaler.scale(loss).backward(); scaler.step(opt); scaler.update()
    torch.cuda.synchronize()
    gpu = (time.perf_counter() - t) / 12
    print(f"gpu fwd+bwd batch32: {gpu*1000:.1f} ms -> {32/gpu:.0f} img/s", flush=True)

    print(f"\nESTIMATE epoch({n}): data={n/(1/aug)/60:.1f} min | gpu={n/(32/gpu)/60:.1f} min", flush=True)


if __name__ == "__main__":
    main()
