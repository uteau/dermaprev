# Model Card — DermaPrev Team Classifier

## Overview

| Field | Value |
|---|---|
| Name / version | `ham10000-efficientnet-b0-v1` |
| Entry point | `app.analysis.team:TeamClassifier` (`kind = "team"`) |
| Task | 7-class skin lesion classification (HAM10000) |
| Purpose | **Preliminary orientation only.** Not a diagnosis. |
| Backbone | EfficientNet-B0, ImageNet-initialised, fine-tuned |
| Input | RGB image, bicubic short-side resize + 224² centre crop, ImageNet normalisation |
| Output | Softmax probabilities per label (sum = 1) + normalised entropy uncertainty (MC-Dropout) |
| Predecessor | `app.analysis.demo:DemoClassifier` (simulated, no model) |

This card describes the **screening-oriented** classifier integrated into the
DermaPrev backend. It replaces the demo classifier for real-image inference while
keeping the same `Classifier` contract (`Prediction`, `run_classifier`).

## Labels (HAM10000, report Table 7)

| Code | Class | Risk tier |
|---|---|---|
| `nv` | Nevus (mole) | benign |
| `mel` | Melanoma | **high** |
| `bkl` | Benign keratosis | benign |
| `bcc` | Basal cell carcinoma | **high** |
| `akiec` | Actinic keratosis / intraepithelial carcinoma | **high** |
| `vasc` | Vascular lesion | benign |
| `df` | Dermatofibroma | benign |

`HIGH_RISK = {mel, bcc, akiec}`.

## Training data

HAM10000, deduplicated to 9 962 images (exact perceptual duplicates removed before
splitting). Stratified split:

| Split | n | akiec | bcc | bkl | df | mel | nv | vasc |
|---|---|---|---|---|---|---|---|---|
| train | 6 952 | 221 | 369 | 778 | 86 | 744 | 4 671 | 83 |
| val | 1 535 | 67 | 84 | 153 | 8 | 186 | 1 011 | 26 |
| test | 1 475 | 39 | 61 | 166 | 20 | 179 | 978 | 32 |

Class imbalance is ~56:1 (nv vs df). `mel`, `bcc`, `akiec` are the clinically
critical, minority classes.

## Training recipe

- EfficientNet-B0 @ 224 px, ImageNet init (`timm`).
- Class-weighted **cross-entropy** with label smoothing 0.1 and inverse-frequency
  weights softened by `1/count**0.5` (avoids the 8-sample `df` class dominating).
- `WeightedRandomSampler` for balanced minibatches.
- AdamW, lr 3e-4 peak, cosine schedule, 25 epochs, batch 32, AMP on CUDA.
- Model selection by **validation balanced accuracy** (most stable metric with
  tiny classes); early stopping, patience 6.
- MC-Dropout at inference (20 passes) for an uncertainty estimate.

> Design note: an earlier **Focal Loss** baseline (γ=2, full inverse-frequency
> weights) reached val F1-macro 0.584 and overfit the 8-sample `df` class
> (recall 1.0). CE + sampler + softened weights traded that artificial recall for
> a better-balanced model (F1-macro 0.664) — see "Experiments".

## Metrics

### Validation, argmax (default decision rule)

| Metric | Value |
|---|---|
| Accuracy | 0.779 |
| Balanced accuracy | 0.747 |
| F1-macro | 0.664 |

Per-class (validation):

| Class | Support | Precision | Recall | F1 | AUC |
|---|---|---|---|---|---|
| nv | 1011 | 0.945 | 0.815 | 0.875 | 0.940 |
| mel | 186 | 0.486 | 0.672 | 0.564 | 0.893 |
| bkl | 153 | 0.598 | 0.699 | 0.645 | 0.921 |
| bcc | 84 | 0.610 | 0.762 | 0.677 | 0.937 |
| akiec | 67 | 0.657 | 0.657 | 0.657 | 0.930 |
| vasc | 26 | 0.634 | 1.000 | 0.776 | 0.999 |
| df | 8 | 0.357 | 0.625 | 0.455 | 0.952 |

### Calibrated thresholds (screening sensitivity rule)

Argmax maximises accuracy, not cancer sensitivity. Per-class thresholds were
fitted **on validation only** to hit clinical recall targets, then frozen:

| Class | Threshold | Val target recall | Val recall | Val precision |
|---|---|---|---|---|
| mel | 0.156 | 0.80 | 0.801 | 0.388 |
| bcc | 0.521 | 0.70 | 0.702 | 0.694 |
| akiec | 0.351 | 0.65 | 0.657 | 0.698 |

A high-risk class crossing its threshold escalates the case to level **alto** in
`assign_level`, even if it is not the argmax label.

### Held-out test, argmax vs calibrated thresholds

| Metric | Test (argmax) | Test (thresholds) |
|---|---|---|
| Balanced accuracy | 0.716 | 0.708 |
| F1-macro | — | 0.661 |
| Recall `mel` | — | 0.743 |
| Recall `bcc` | — | 0.787 |
| Recall `akiec` | — | 0.487 |

## Experiments

| Run | Loss / sampler | Selection | Val BA | Val F1-macro | Val recall mel / bcc / akiec |
|---|---|---|---|---|---|
| `baseline` | Focal γ=2, full weights | recall_hrisk | 0.766 | 0.584 | 0.656 / 0.786 / 0.702 |
| `exp_ce_sampler` | CE + sampler + softened weights | balanced acc | 0.747 | **0.664** | 0.672 / 0.762 / 0.657 |

`exp_ce_sampler` is the integrated model: higher F1-macro, better melanoma AUC
(0.893 vs 0.853), no overfitting on `df`.

## Known limitations

- **Melanoma recall (test 0.743) is below the 0.80 target.** The threshold can be
  pushed harder at the cost of precision; this is a sensitivity/specificity trade
  tuned for screening, not diagnosis.
- **`akiec` collapses on test (0.487).** Only 221 training images; threshold
  calibrated on 67 val samples does not transfer. This is a **data scarcity**
  limit, not a tuning bug — more `akiec` data or a larger backbone is the fix.
- **Low precision on high-risk classes when thresholds are lowered** (mel ~0.39):
  expect many false positives by design. Every result still shows the medical
  disclaimer and "consult a professional"; the model never emits a diagnosis.
- **HAM10000 bias**: dermatoscopic images from a few sources; performance on
  phone photos (the app's real input) is **not** validated.
- **Tiny classes (`df`=8, `vasc`=26 in val)** yield unstable per-class metrics.

## Ethical / safety notes

- The system is an **orientation tool**; it must never be presented as a diagnosis.
- Sensitivity-first design is intentional: a missed melanoma is worse than a
  false alarm that leads to a check-up.
- No image is persisted; inference runs in a bounded thread with a 15 s timeout.

## Reproducing

```bash
cd ml
.venv/Scripts/python.exe train.py --run exp_ce_sampler --epochs 25 \
  --loss ce --sampler weighted --weight-power 0.5 \
  --select-metric balanced_accuracy --patience 6
.venv/Scripts/python.exe tune_thresholds.py --run exp_ce_sampler   # fits thresholds.json on val
.venv/Scripts/python.exe eval_test_thresholds.py --run exp_ce_sampler  # honest test check
```

Artifacts: `ml/experiments/exp_ce_sampler/{best.pt, thresholds.json, val_metrics.json,
test_metrics_thresholds.json, curves.png, cm_val.png}`.
