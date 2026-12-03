"""Pre-resize HAM10000 JPEGs to a fixed cache to make the DataLoader GPU-bound.

The originals are 600x450. Decoding + augmentation them every epoch costs more
than the GPU forward/backward, so we resize once (short side 256, preserving
aspect) and store as high-quality JPEG. Training then RandomResizedCrops from
this cache, which is still larger than the 224 training resolution and keeps
enough detail for meaningful augmentation.

Run: ml/.venv/Scripts/python.exe ml/build_cache.py
Outputs: ml/data/cache256/<image_id>.jpg
"""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

ML_DIR = Path(__file__).resolve().parent
SRC = ML_DIR / "data" / "images"
QUALITY = 95
# Defaults for the standard run; overridden by CLI (see main).
DST = ML_DIR / "data" / "cache256"
SHORT_SIDE = 256


def resize_one(task: tuple[str, str, int]) -> bool:
    """Resize one image. Takes (image_id, dst_dir, short_side) explicitly.

    Params are passed as arguments, not read from module globals: on Windows
    (spawn) child processes do not inherit globals reassigned in `main`, which
    made an earlier version resolve DST to the default cache and skip work.
    """
    image_id, dst_dir, short_side = task
    dst = Path(dst_dir) / f"{image_id}.jpg"
    if dst.exists():
        return False
    with Image.open(SRC / f"{image_id}.jpg") as im:
        im = im.convert("RGB")
        w, h = im.size
        scale = short_side / min(w, h)
        new_size = (max(1, round(w * scale)), max(1, round(h * scale)))
        im = im.resize(new_size, Image.Resampling.BICUBIC)
        im.save(dst, "JPEG", quality=QUALITY, optimize=True)
    return True


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--short-side", type=int, default=SHORT_SIDE,
                    help="resize so the short side equals this (default 256)")
    ap.add_argument("--dst", type=Path, default=None,
                    help="output dir (default data/cache<short_side>)")
    ap.add_argument("--overwrite", action="store_true",
                    help="ignore existing files and rewrite them")
    args = ap.parse_args()
    short_side = args.short_side
    dst = args.dst or (ML_DIR / "data" / f"cache{short_side}")
    dst.mkdir(parents=True, exist_ok=True)
    if args.overwrite:
        for p in dst.glob("*.jpg"):
            p.unlink()

    ids = sorted(p.stem for p in SRC.glob("*.jpg"))
    print(f"caching {len(ids)} images to {dst} (short side {short_side})", flush=True)
    with ProcessPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(resize_one, [(i, str(dst), short_side) for i in ids], chunksize=64))
    created = sum(results)
    report = {"requested": len(ids), "created": created,
              "already_present": len(ids) - created, "short_side": short_side}
    (ML_DIR / "experiments" / f"cache_report_{short_side}.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report), flush=True)


if __name__ == "__main__":
    main()
