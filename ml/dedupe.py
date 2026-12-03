"""Remove exact perceptual duplicates from HAM10000 and rebuild the splits.

The dHash produced by eda_images.py is 64-bit, so identical hashes mean
identical resized images (near-certain exact duplicates). For each duplicated
group we keep one image (lexicographically smallest image_id for
determinism), drop the rest, and rewrite the splits so no lesion is orphaned.

Run: ml/.venv/Scripts/python.exe ml/dedupe.py
Outputs: ml/data/splits.csv (rebuilt), ml/experiments/dedupe_report.json
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from make_splits import CLASSES, SEED, TEST_SIZE, VAL_SIZE, check_no_leakage, distribution

ML_DIR = Path(__file__).resolve().parent
STATS = ML_DIR / "data" / "image_stats.csv"
META = ML_DIR / "data" / "HAM10000_metadata.csv"
SPLITS = ML_DIR / "data" / "splits.csv"
OUT = ML_DIR / "experiments" / "dedupe_report.json"


def load_metadata() -> pd.DataFrame:
    df = pd.read_csv(META, sep=None, engine="python")
    df.columns = [c.strip() for c in df.columns]
    return df[["lesion_id", "image_id", "dx"]].drop_duplicates(subset=["image_id"])


def kept_ids(stats: pd.DataFrame) -> tuple[set[str], dict]:
    """Return the image ids to keep after removing exact dHash duplicates."""
    ok = stats[stats["error"].isna() & stats["dhash"].notna()]
    dup_mask = ok["dhash"].duplicated(keep=False)
    dup = ok[dup_mask].sort_values("image_id")

    groups = {}
    for dhash, g in dup.groupby("dhash"):
        ids = list(g["image_id"])
        if len(ids) > 1:
            groups[dhash] = ids

    to_drop: set[str] = set()
    for ids in groups.values():
        to_drop.update(ids[1:])  # keep the first (lexicographic), drop the rest

    kept = set(ok["image_id"]) - to_drop
    report = {
        "duplicate_groups": len(groups),
        "images_dropped": len(to_drop),
        "group_sizes": sorted((len(v) for v in groups.values()), reverse=True),
        "sample_group": next(iter(groups.values()), None),
    }
    return kept, report


def make_splits(df: pd.DataFrame) -> pd.DataFrame:
    """Same algorithm/seed as make_splits.py, now over the deduplicated frame."""
    from sklearn.model_selection import GroupShuffleSplit

    gss_test = GroupShuffleSplit(n_splits=1, test_size=TEST_SIZE, random_state=SEED)
    trainval_idx, test_idx = next(gss_test.split(df, groups=df["lesion_id"]))
    trainval = df.iloc[trainval_idx]
    test = df.iloc[test_idx].copy()
    test["split"] = "test"

    val_frac = round(VAL_SIZE / (1.0 - TEST_SIZE), 4)
    gss_val = GroupShuffleSplit(n_splits=1, test_size=val_frac, random_state=SEED)
    tr_idx, va_idx = next(gss_val.split(trainval, groups=trainval["lesion_id"]))
    train = trainval.iloc[tr_idx].copy()
    train["split"] = "train"
    val = trainval.iloc[va_idx].copy()
    val["split"] = "val"

    out = pd.concat([train, val, test], ignore_index=True)
    return out[["image_id", "lesion_id", "dx", "split"]]


def main() -> None:
    stats = pd.read_csv(STATS)
    meta = load_metadata()
    keep, dup_report = kept_ids(stats)

    before = len(meta)
    meta = meta[meta["image_id"].isin(keep)].reset_index(drop=True)
    dup_report["images_before"] = before
    dup_report["images_after"] = len(meta)
    dup_report["dropped_by_class"] = (
        pd.read_csv(STATS).merge(
            load_metadata(), on="image_id", how="left"
        ).query("image_id not in @keep")["dx"].value_counts().to_dict()
    )

    splits = make_splits(meta)
    leak = check_no_leakage(splits)
    assert all(v == 0 for v in leak.values()), f"DATA LEAKAGE: {leak}"

    splits.to_csv(SPLITS, index=False)
    summary = {
        "seed": SEED,
        "class_order": CLASSES,
        "leakage_check": leak,
        "dedupe": dup_report,
        **distribution(splits),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(summary, indent=2, default=int))
    print(json.dumps(summary, indent=2, default=int))


if __name__ == "__main__":
    main()
