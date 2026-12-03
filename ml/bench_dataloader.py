"""Measure where training time goes: data loading vs GPU compute.

Run: ml/.venv/Scripts/python.exe ml/bench_dataloader.py
"""

from __future__ import annotations

import time
from pathlib import Path

import pandas as pd
import torch
from torch.utils.data import DataLoader

from preprocess import train_transform
from train import LesionDataset

ML_DIR = Path(__file__).resolve().parent
SPLITS = ML_DIR / "data" / "splits.csv"


def main() -> None:
    df = pd.read_csv(SPLITS)
    train_df = df[df["split"] == "train"].head(1024).reset_index(drop=True)
    ds = LesionDataset(train_df, train_transform())

    for workers in (0, 4, 8):
        loader = DataLoader(ds, batch_size=32, shuffle=False, num_workers=workers,
                            persistent_workers=workers > 0)
        t = time.perf_counter()
        for _ in loader:
            pass
        dt = time.perf_counter() - t
        print(f"workers={workers}: {dt:.2f}s for {len(ds)} imgs -> {len(ds)/dt:.0f} img/s", flush=True)

    # GPU step cost with a fixed batch, decoupled from the loader.
    import timm
    model = timm.create_model("efficientnet_b0", pretrained=False, num_classes=7).cuda()
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3)
    loss_fn = torch.nn.CrossEntropyLoss()
    x = torch.randn(32, 3, 224, 224, device="cuda")
    y = torch.randint(0, 7, (32,), device="cuda")
    for _ in range(3):
        opt.zero_grad(); loss_fn(model(x), y).backward(); opt.step()
    torch.cuda.synchronize()
    t = time.perf_counter()
    for _ in range(10):
        opt.zero_grad(); loss_fn(model(x), y).backward(); opt.step()
    torch.cuda.synchronize()
    gpu_step = (time.perf_counter() - t) / 10
    print(f"gpu step batch32: {gpu_step*1000:.1f} ms -> {32/gpu_step:.0f} img/s", flush=True)


if __name__ == "__main__":
    main()
