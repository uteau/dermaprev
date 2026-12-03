"""GPU throughput benchmark to size the HAM10000 training runs.

Run: ml/.venv/Scripts/python.exe ml/bench_gpu.py
Reports real images/s and estimated epoch time for the planned base model.
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import timm
import torch
import torch.nn as nn

OUT = Path(__file__).resolve().parent / "experiments" / "gpu_bench.json"
N_CLASSES = 7


def log(msg: str) -> None:
    """Print and flush so output survives when the process is launched headless."""
    print(msg, flush=True)


def bench(model_name: str, img_size: int, batch: int, steps: int = 10) -> dict:
    torch.backends.cudnn.benchmark = True
    device = "cuda"
    model = timm.create_model(model_name, pretrained=False, num_classes=N_CLASSES).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3)
    loss_fn = nn.CrossEntropyLoss()

    x = torch.randn(batch, 3, img_size, img_size, device=device)
    y = torch.randint(0, N_CLASSES, (batch,), device=device)

    for _ in range(3):  # warm-up (cudnn autotune)
        opt.zero_grad()
        loss_fn(model(x), y).backward()
        opt.step()
    torch.cuda.synchronize()

    start = time.perf_counter()
    for _ in range(steps):
        opt.zero_grad()
        loss_fn(model(x), y).backward()
        opt.step()
    torch.cuda.synchronize()
    per_step = (time.perf_counter() - start) / steps

    img_per_s = batch / per_step
    return {
        "model": model_name,
        "img_size": img_size,
        "batch": batch,
        "step_ms": round(per_step * 1000, 1),
        "img_per_s": round(img_per_s, 1),
        "epoch_min_train_7150": round(7150 / img_per_s / 60, 2),
        "vram_peak_mb": torch.cuda.max_memory_allocated() // (1024 * 1024),
    }


def main() -> None:
    log(f"torch {torch.__version__} cuda_built {torch.version.cuda}")
    log(f"gpu {torch.cuda.get_device_name(0)} cap {torch.cuda.get_device_capability(0)}")
    results = []
    for name, size, batch in [
        ("efficientnet_b0", 224, 32),
        ("efficientnet_b0", 224, 64),
        ("efficientnet_b0", 384, 32),
        ("resnet50", 224, 32),
    ]:
        torch.cuda.empty_cache()
        torch.cuda.reset_peak_memory_stats()
        r = bench(name, size, batch)
        results.append(r)
        log(json.dumps(r))
    for r in results:
        log(str(r))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(results, indent=2))
    log("done")


if __name__ == "__main__":
    main()

