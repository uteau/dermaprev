"""EDA of HAM10000 metadata to ground the Phase 1 decisions.

Run: uv run python ml/eda.py
Outputs: ml/experiments/eda_report.json and a human-readable summary on stdout.

Reads only metadata (no images), so it runs in seconds. Image sizes and
duplicate detection are added in Phase 2 once the JPEGs are downloaded.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

ML_DIR = Path(__file__).resolve().parent
META = ML_DIR / "data" / "HAM10000_metadata.csv"
OUT = ML_DIR / "experiments" / "eda_report.json"

# Level mapping from Tabla 7 of the report (patient-facing orientation).
HIGH = {"mel", "bcc", "akiec"}
LOW = {"nv", "bkl", "df", "vasc"}


def summarize(df: pd.DataFrame) -> dict:
    n = len(df)
    counts = df["dx"].value_counts()
    pct = (counts / n * 100).round(2).to_dict()
    lesions = df.groupby("dx")["lesion_id"].nunique().to_dict()
    imgs_per_lesion = df.groupby("lesion_id").size()
    duplicates = {}
    for dx, group in df.groupby("dx"):
        dups = group.duplicated(subset=["lesion_id"], keep=False)
        duplicates[dx] = int(dups.sum())
    return {
        "total_images": int(n),
        "total_lesions": int(df["lesion_id"].nunique()),
        "class_counts": counts.to_dict(),
        "class_pct": pct,
        "lesions_per_class": {k: int(v) for k, v in lesions.items()},
        "images_per_lesion": {
            "mean": round(float(imgs_per_lesion.mean()), 2),
            "max": int(imgs_per_lesion.max()),
            "singletons": int((imgs_per_lesion == 1).sum()),
        },
        "images_sharing_a_lesion_id": duplicates,
        "high_risk_images": int(df["dx"].isin(HIGH).sum()),
        "high_risk_pct": round(df["dx"].isin(HIGH).mean() * 100, 2),
        "low_risk_images": int(df["dx"].isin(LOW).sum()),
        "low_risk_pct": round(df["dx"].isin(LOW).mean() * 100, 2),
        "imbalance_ratio_majority_minority": round(
            float(counts.max() / counts.min()), 2
        ),
        "age_missing_pct": round(float(df["age"].isna().mean() * 100), 2),
        "sex_counts": df["sex"].value_counts().to_dict(),
        "dx_type_counts": df["dx_type"].value_counts().to_dict(),
        "dataset_counts": df["dataset"].value_counts().to_dict(),
        "top_localizations": df["localization"].value_counts().head(5).to_dict(),
    }


def main() -> None:
    df = pd.read_csv(META, sep=None, engine="python")
    df.columns = [c.strip() for c in df.columns]
    report = summarize(df)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
