"""Reproducible train/val/test split for HAM10000.

Groups by `lesion_id` so the same lesion never appears in two partitions
(prevents data leakage). Deterministic given SEED.

Run: ml/.venv/Scripts/python.exe ml/make_splits.py
Outputs: ml/data/splits.csv (image_id, lesion_id, dx, split) and a summary JSON.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
from sklearn.model_selection import GroupShuffleSplit

ML_DIR = Path(__file__).resolve().parent
META = ML_DIR / "data" / "HAM10000_metadata.csv"
SPLITS = ML_DIR / "data" / "splits.csv"
SUMMARY = ML_DIR / "experiments" / "split_summary.json"

SEED = 42
VAL_SIZE = 0.15
TEST_SIZE = 0.15  # fraction of the whole dataset held out at the end
CLASSES = ["nv", "mel", "bkl", "bcc", "akiec", "vasc", "df"]


def load_metadata() -> pd.DataFrame:
    df = pd.read_csv(META, sep=None, engine="python")
    df.columns = [c.strip() for c in df.columns]
    df = df[["lesion_id", "image_id", "dx"]].copy()
    # HAM10000 metadata sometimes contains duplicate rows; keep one per image.
    df = df.drop_duplicates(subset=["image_id"]).reset_index(drop=True)
    return df


def make_splits(df: pd.DataFrame) -> pd.DataFrame:
    # First carve out the test set as whole lesions.
    gss_test = GroupShuffleSplit(n_splits=1, test_size=TEST_SIZE, random_state=SEED)
    trainval_idx, test_idx = next(gss_test.split(df, groups=df["lesion_id"]))
    trainval = df.iloc[trainval_idx]
    test = df.iloc[test_idx].copy()
    test["split"] = "test"

    # Then split train/val from the remainder, again by lesion group.
    val_frac = round(VAL_SIZE / (1.0 - TEST_SIZE), 4)
    gss_val = GroupShuffleSplit(n_splits=1, test_size=val_frac, random_state=SEED)
    tr_idx, va_idx = next(gss_val.split(trainval, groups=trainval["lesion_id"]))
    train = trainval.iloc[tr_idx].copy()
    train["split"] = "train"
    val = trainval.iloc[va_idx].copy()
    val["split"] = "val"

    out = pd.concat([train, val, test], ignore_index=True)
    return out[["image_id", "lesion_id", "dx", "split"]]


def check_no_leakage(splits: pd.DataFrame) -> dict:
    sets = {s: set(g["lesion_id"]) for s, g in splits.groupby("split")}
    pairs = {
        "train_val": len(sets["train"] & sets["val"]),
        "train_test": len(sets["train"] & sets["test"]),
        "val_test": len(sets["val"] & sets["test"]),
    }
    return pairs


def distribution(splits: pd.DataFrame) -> dict:
    counts = (
        splits.groupby(["split", "dx"])
        .size()
        .unstack(fill_value=0)
        .reindex(columns=CLASSES, fill_value=0)
    )
    pct = (counts.T / counts.sum(axis=1)).T.round(2) * 100
    return {
        "counts": counts.to_dict(orient="index"),
        "pct": pct.to_dict(orient="index"),
        "totals": splits.groupby("split").size().to_dict(),
        "lesions": splits.groupby("split")["lesion_id"].nunique().to_dict(),
    }


def main() -> None:
    df = load_metadata()
    splits = make_splits(df)
    leak = check_no_leakage(splits)
    assert all(v == 0 for v in leak.values()), f"DATA LEAKAGE: {leak}"
    dist = distribution(splits)

    splits.to_csv(SPLITS, index=False)
    summary = {
        "seed": SEED,
        "val_size": VAL_SIZE,
        "test_size": TEST_SIZE,
        "class_order": CLASSES,
        "leakage_check": leak,
        **dist,
    }
    SUMMARY.parent.mkdir(parents=True, exist_ok=True)
    SUMMARY.write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2, default=int))


if __name__ == "__main__":
    main()
