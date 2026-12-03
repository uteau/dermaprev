"""Image-level EDA for HAM10000: sizes, aspect ratios, corrupt files, duplicates.

Reads every JPG once and writes a CSV of (image_id, width, height, dhash) so
downstream steps can detect near duplicates and validate the preprocessing.

Run: ml/.venv/Scripts/python.exe ml/eda_images.py
Outputs: ml/data/image_stats.csv and ml/experiments/image_eda.json
"""

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pandas as pd
from PIL import Image

ML_DIR = Path(__file__).resolve().parent
IMG_DIR = ML_DIR / "data" / "images"
STATS = ML_DIR / "data" / "image_stats.csv"
OUT = ML_DIR / "experiments" / "image_eda.json"


def dhash(path: Path, size: int = 8) -> str:
    """Difference hash: cheap perceptual fingerprint to find near duplicates."""
    with Image.open(path) as im:
        im = im.convert("L").resize((size + 1, size), Image.Resampling.LANCZOS)
        pixels = list(im.getdata())
    bits = []
    for row in range(size):
        for col in range(size):
            left = pixels[row * (size + 1) + col]
            right = pixels[row * (size + 1) + col + 1]
            bits.append("1" if left > right else "0")
    return f"{int(''.join(bits), 2):016x}"


def inspect(path: Path) -> dict:
    try:
        with Image.open(path) as im:
            w, h = im.size
            mode = im.mode
        return {"image_id": path.stem, "width": w, "height": h, "mode": mode,
                "dhash": dhash(path), "error": None}
    except Exception as e:  # corrupt or unreadable file
        return {"image_id": path.stem, "width": None, "height": None, "mode": None,
                "dhash": None, "error": type(e).__name__}


def main() -> None:
    files = sorted(IMG_DIR.glob("*.jpg"))
    print(f"found {len(files)} jpg files", flush=True)
    with ThreadPoolExecutor(max_workers=8) as ex:
        rows = list(ex.map(inspect, files))

    df = pd.DataFrame(rows)
    df.to_csv(STATS, index=False)

    ok = df[df["error"].isna()]
    sizes = (ok["width"].astype(str) + "x" + ok["height"].astype(str)).value_counts()
    dup_hashes = ok["dhash"].duplicated(keep=False)
    report = {
        "total_files": int(len(df)),
        "unreadable": int(df["error"].notna().sum()),
        "width": {"min": int(ok["width"].min()), "max": int(ok["width"].max()),
                  "median": float(ok["width"].median())},
        "height": {"min": int(ok["height"].min()), "max": int(ok["height"].max()),
                   "median": float(ok["height"].median())},
        "top_sizes": sizes.head(5).to_dict(),
        "image_modes": ok["mode"].value_counts().to_dict(),
        "exact_perceptual_duplicates": int(dup_hashes.sum()),
        "below_512_on_either_side": int(((ok["width"] < 512) | (ok["height"] < 512)).sum()),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
