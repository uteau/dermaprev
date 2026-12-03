"""Find the fastest DataLoader config for this machine with real data + GPU.

Run: ml/.venv/Scripts/python.exe ml/bench_workers.py
"""

from __future__ import annotations

import time
from pathlib import Path

import pandas as pd
import timm
import torch
from torch.utils.data import DataLoader

import train as T
from preprocess import train_transform

ML_DIR = Path(__file__).resolve().parent
T.IMG_DIR = ML_DIR / "data" / "cache256"


def main() -> None:
    df = pd.read_csv(ML_DIR / "data" / "splits.csv")
    tr = df[df["split"] == "train"].reset_index(drop=True)
    ds = T.LesionDataset(tr, train_transform())
    weights = T.class_weights(tr).cuda()

    for workers in (0, 2, 4, 6):
        loader = DataLoader(ds, batch_size=32, shuffle=True, num_workers=workers,
                            pin_memory=True, persistent_workers=workers > 0)
        model = timm.create_model("efficientnet_b0", pretrained=False, num_classes=7).cuda().train()
        crit = T.FocalLoss(weights)
        opt = torch.optim.AdamW(model.parameters(), lr=3e-4)
        scaler = torch.amp.GradScaler("cuda")

        seen, start = 0, time.perf_counter()
        for x, y in loader:
            x = x.cuda(non_blocking=True)
            y = y.cuda(non_blocking=True)
            opt.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda"):
                loss = crit(model(x), y)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            seen += x.size(0)
            if seen >= 480:
                break
        torch.cuda.synchronize()
        dt = time.perf_counter() - start
        est = len(tr) / (seen / dt) / 60
        print(f"workers={workers}: {seen/dt:.0f} img/s -> epoch ~{est:.1f} min", flush=True)


if __name__ == "__main__":
    main()
