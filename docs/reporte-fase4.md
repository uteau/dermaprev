# Reporte de Resultados — Fase 4 (Experimentos de mejora)

**Fecha:** 2026-12-01
**Modelo base integrado:** `exp_ce_sampler` (EfficientNet-B0 @224)
**Experimento nuevo:** `exp_b0_320_oversample` (EfficientNet-B0 @320 + oversampling `mel`/`akiec`)

---

## 1. Resumen ejecutivo

Se evaluó una segunda iteración de mejora del clasificador HAM10000 para subir el
recall de melanoma (`mel`) e intentar recuperar `akiec`.

**Conclusión:** el nuevo experimento **mejora en validación pero generaliza peor
en test**. El oversampling agresivo de la clase minoritaria `akiec` provocó
overfitting: el modelo memoriza el train y no aprende features transferibles.

**Decisión:** se mantiene **`exp_ce_sampler`** como modelo de producción. El
experimento `exp_b0_320_oversample` se archiva como resultado negativo con
aprendizajes documentados.

---

## 2. Configuración de los experimentos

| Parámetro | `exp_ce_sampler` (producción) | `exp_b0_320_oversample` (nuevo) |
|---|---|---|
| Backbone | EfficientNet-B0 | EfficientNet-B0 |
| Resolución | 224 px | **320 px** |
| Loss | CE + label smoothing 0,1 | CE + label smoothing 0,1 |
| Class weights | `1/count**0.5` | `1/count**0.5` |
| Sampler | WeightedRandomSampler | WeightedRandomSampler + **boost ×2 a `mel`/`akiec`** |
| Selección | balanced accuracy | balanced accuracy |
| Épocas / early stop | 24 / paciencia 6 | 19 (mejor) / paciencia 6 |
| Tiempo de cómputo | ~32 min | ~53 min |

Ambos: AdamW, lr 3e-4, cosine, batch 32, AMP, MC-Dropout 20 pasadas en inferencia.

---

## 3. Resultados en validación (argmax)

| Métrica | `exp_ce_sampler` | `exp_b0_320_oversample` | Δ |
|---|---|---|---|
| Balanced accuracy | 0,747 | **0,808** | +0,061 |
| F1 macro | 0,664 | **0,700** | +0,036 |
| Recall `mel` | 0,672 | 0,737 | +0,065 |
| Recall `bcc` | 0,762 | 0,821 | +0,059 |
| Recall `akiec` | 0,657 | 0,642 | −0,015 |

En validación, el nuevo modelo **parece claramente mejor**: +6 pts de balanced
accuracy. Este es el punto donde una lectura ingenua concluiría "mejor modelo".

---

## 4. Resultados en test (regla de umbrales calibrados en val)

Esta es la **prueba honesta de generalización**: los umbrales se ajustaron en
validación y se aplicaron sin cambios al conjunto de test nunca visto.

| Métrica | `exp_ce_sampler` | `exp_b0_320_oversample` | Δ |
|---|---|---|---|
| Balanced accuracy | **0,708** | 0,628 | −0,080 |
| F1 macro | **0,661** | 0,590 | −0,071 |
| Recall `mel` | 0,743 | 0,788 | +0,045 |
| Recall `bcc` | **0,787** | 0,721 | −0,066 |
| Recall `akiec` | **0,487** | 0,333 | −0,154 |

Per-class en test (`exp_b0_320_oversample`):

| Clase | Recall | Precision | F1 | Soporte |
|---|---|---|---|---|
| nv | 0,772 | 0,955 | 0,854 | 978 |
| mel | 0,788 | 0,352 | 0,487 | 179 |
| bkl | 0,488 | 0,786 | 0,602 | 166 |
| bcc | 0,721 | 0,595 | 0,652 | 61 |
| akiec | 0,333 | 0,260 | 0,292 | 39 |
| vasc | 0,844 | 0,818 | 0,831 | 32 |
| df | 0,450 | 0,375 | 0,409 | 20 |

### Lectura

- Solo **`mel` mejora en test** (0,743 → 0,788): el oversampling de melanoma sí
  tuvo efecto transferible.
- **`bcc` y `akiec` caen**. `akiec` en test es **0,333 vs 0,487**: un tercio de
  las queratosis actínicas que el modelo anterior detectaba ahora se le escapan.
- El `bkl` (queratosis benigna) se lo "come" `akiec` (recall bkl 0,70 → 0,49):
  con solo 221 muestras de `akiec` en train, repetirlas ×2 confunde la clase con
  su vecina benigna.

---

## 5. Diagnóstico: overfitting a la clase minoritaria

El gap **val BA 0,808 → test BA 0,628** (−0,18) no aparece en el modelo de
producción (val 0,747 → test 0,708, −0,04). La diferencia es el **boost ×2 a
`mel`/`akiec`**:

- `akiec` tiene 221 imágenes de train. Con boost, cada época la ve ~2× más
  seguido. El modelo memoriza esas 221 imágenes (recall val alto) pero no
  generaliza (recall test bajo).
- El 320 px no es el problema: da más detalle y ayuda a `mel`, pero amplifica
  el overfitting cuando la clase es minúscula.

**Lección:** el oversampling es efectivo cuando la clase tiene masa crítica
(`mel`, 744 train). Con 221 muestras, el oversampling agresivo sobreajusta. La
solución real para `akiec` es **más datos o augmentation específica**, no repetir
las mismas 221 imágenes.

---

## 6. Prueba de integración end-to-end

Prueba hecha con el backend real (`TeamClassifier` → `TimmClassifier`), MC-Dropout
10 pasadas, sobre las 3 fotos de ejemplo:

| Imagen | `exp_ce_sampler` (producción) | `exp_b0_320_oversample` |
|---|---|---|
| lesion-1.jpg | `nv` 0,731 · sin flags | `nv` 0,771 · sin flags |
| lesion-2.jpg | `mel` 0,545 · flag `mel` | `mel` 0,508 · flag `mel` |
| lesion-3.jpg | `mel` 0,623 · flag `mel` | `bcc` 0,339 · flags `mel`+`bcc` |

Verificaciones (ambos pasan):
- Suma de probabilidades = 1,0 (contrato).
- Incertidumbre MC-Dropout calculada.
- Flags `high_risk_flags` coherentes con los umbrales cargados de `thresholds.json`.
- `thresholds_loaded = True`.

**Observación:** en `lesion-3`, el modelo nuevo baja la confianza de `mel` y
marca `bcc` como empatado — consecuencia de los umbrales más bajos que necesita
para compensar. El de producción mantiene una `mel` más alta y limpia.

---

## 7. Tabla comparativa global (3 modelos)

| Modelo | Val BA | Val F1 | Test BA | Test F1 | Test recall mel/bcc/akiec |
|---|---|---|---|---|---|
| `baseline` (focal) | 0,766 | 0,584 | — | — | — |
| **`exp_ce_sampler`** | 0,747 | 0,664 | **0,708** | **0,661** | **0,743 / 0,787 / 0,487** |
| `exp_b0_320_oversample` | **0,808** | **0,700** | 0,628 | 0,590 | 0,788 / 0,721 / 0,333 |

---

## 8. Recomendaciones

1. **Producción:** mantener `exp_ce_sampler`. Es el más estable y el de mejor
   test en balanced accuracy, F1 y `akiec`.
2. **`mel`:** el 320 px + oversampling mostró una mejora real (recall test 0,788).
   Vale un experimento **aislado** que combine 320 px + oversampling **solo de
   `mel`** (no `akiec`), sin tocar `akiec`.
3. **`akiec`:** no resolver con oversampling. Opciones por prioridad:
   - Augmentation específica fuerte (elastica, mixup) para `akiec`.
   - Recopilar más imágenes de queratosis actínica.
   - Agrupar `akiec` con `bkl` como "queratosis" si la granularidad no es crítica
     clínicamente (decisión de producto, no técnica).
4. **Umbral de screening:** el modelo de producción logra recall `mel` 0,743 en
   test con precisión 0,40. Es el compromiso sensibilidad/precisión correcto para
   orientación, pero debe documentarse explícitamente al usuario.

---

## 9. Artefactos

```
ml/experiments/exp_ce_sampler/            # producción
  best.pt  thresholds.json  val_metrics.json  test_metrics_thresholds.json
ml/experiments/exp_b0_320_oversample/     # experimento archivado
  best.pt  thresholds.json  val_metrics.json  test_metrics_thresholds.json
  curves.png  cm_val.png
ml/data/cache320/                         # cache 320px (one-time)
```

Reproducir:

```bash
cd ml
.venv/Scripts/python.exe build_cache.py --short-side 320
.venv/Scripts/python.exe train.py --run exp_b0_320_oversample --epochs 25 \
  --loss ce --sampler weighted --weight-power 0.5 \
  --oversample mel akiec --oversample-factor 2 \
  --select-metric balanced_accuracy --patience 6 --img-size 320 --image-dir cache320
.venv/Scripts/python.exe tune_thresholds.py --run exp_b0_320_oversample
.venv/Scripts/python.exe eval_test_thresholds.py --run exp_b0_320_oversample
```
