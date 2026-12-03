"""Generate the Phase 4 results report as a Word document.

Content mirrors docs/reporte-fase4.md so the team has an editable deliverable.

Run: uv run --with python-docx python docs/build_reporte_docx.py
Output: docs/reporte-fase4.docx
"""

from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor

DOCS = Path(__file__).resolve().parent
OUT = DOCS / "reporte-fase4.docx"


def h(doc, text, level=1):
    doc.add_heading(text, level=level)


def p(doc, text, bold=False):
    par = doc.add_paragraph()
    run = par.add_run(text)
    run.bold = bold
    return par


def bullet(doc, text):
    doc.add_paragraph(text, style="List Bullet")


def table(doc, headers, rows):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Light Grid Accent 1"
    for i, htext in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.text = ""
        run = cell.paragraphs[0].add_run(htext)
        run.bold = True
    for row in rows:
        cells = t.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = str(val)
    doc.add_paragraph()
    return t


def main() -> None:
    doc = Document()

    # Base style
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    # Title
    title = doc.add_heading("Reporte de Resultados — Fase 4", level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = sub.add_run("Experimentos de mejora del clasificador HAM10000")
    r.italic = True
    r.font.color.rgb = RGBColor(0x55, 0x55, 0x55)

    meta = doc.add_paragraph()
    meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
    meta.add_run("Fecha: 2026-12-01   |   Modelo integrado: exp_ce_sampler   |   "
                 "Experimento nuevo: exp_b0_320_oversample").font.size = Pt(9)

    # 1. Resumen
    h(doc, "1. Resumen ejecutivo", 1)
    p(doc, "Se evaluó una segunda iteración de mejora del clasificador HAM10000 para "
           "subir el recall de melanoma (mel) e intentar recuperar akiec.")
    p(doc, "Conclusión: el nuevo experimento mejora en validación pero generaliza peor en "
           "test. El oversampling agresivo de la clase minoritaria akiec provocó overfitting: "
           "el modelo memoriza el train y no aprende features transferibles.", bold=True)
    p(doc, "Decisión: se mantiene exp_ce_sampler como modelo de producción. El experimento "
           "exp_b0_320_oversample se archiva como resultado negativo documentado.")

    # 2. Configuración
    h(doc, "2. Configuración de los experimentos", 1)
    table(doc,
          ["Parámetro", "exp_ce_sampler (producción)", "exp_b0_320_oversample (nuevo)"],
          [
              ["Backbone", "EfficientNet-B0", "EfficientNet-B0"],
              ["Resolución", "224 px", "320 px"],
              ["Loss", "CE + label smoothing 0,1", "CE + label smoothing 0,1"],
              ["Class weights", "1/count**0.5", "1/count**0.5"],
              ["Sampler", "WeightedRandomSampler", "WeightedRandomSampler + boost ×2 a mel/akiec"],
              ["Selección", "balanced accuracy", "balanced accuracy"],
              ["Épocas / early stop", "24 / paciencia 6", "19 (mejor) / paciencia 6"],
              ["Tiempo de cómputo", "~32 min", "~53 min"],
          ])
    p(doc, "Ambos: AdamW, lr 3e-4, cosine, batch 32, AMP, MC-Dropout 20 pasadas en inferencia.")

    # 3. Validación
    h(doc, "3. Resultados en validación (argmax)", 1)
    table(doc,
          ["Métrica", "exp_ce_sampler", "exp_b0_320_oversample", "Δ"],
          [
              ["Balanced accuracy", "0,747", "0,808", "+0,061"],
              ["F1 macro", "0,664", "0,700", "+0,036"],
              ["Recall mel", "0,672", "0,737", "+0,065"],
              ["Recall bcc", "0,762", "0,821", "+0,059"],
              ["Recall akiec", "0,657", "0,642", "−0,015"],
          ])
    p(doc, "En validación, el nuevo modelo parece claramente mejor (+6 pts de balanced accuracy). "
           "Este es el punto donde una lectura ingenua concluiría 'mejor modelo'.")

    # 4. Test
    h(doc, "4. Resultados en test (umbrales calibrados en val)", 1)
    p(doc, "Prueba honesta de generalización: los umbrales se ajustaron en validación y se "
           "aplicaron sin cambios al conjunto de test nunca visto.")
    table(doc,
          ["Métrica", "exp_ce_sampler", "exp_b0_320_oversample", "Δ"],
          [
              ["Balanced accuracy", "0,708", "0,628", "−0,080"],
              ["F1 macro", "0,661", "0,590", "−0,071"],
              ["Recall mel", "0,743", "0,788", "+0,045"],
              ["Recall bcc", "0,787", "0,721", "−0,066"],
              ["Recall akiec", "0,487", "0,333", "−0,154"],
          ])
    p(doc, "Per-class en test (exp_b0_320_oversample):", bold=True)
    table(doc,
          ["Clase", "Recall", "Precision", "F1", "Soporte"],
          [
              ["nv", "0,772", "0,955", "0,854", "978"],
              ["mel", "0,788", "0,352", "0,487", "179"],
              ["bkl", "0,488", "0,786", "0,602", "166"],
              ["bcc", "0,721", "0,595", "0,652", "61"],
              ["akiec", "0,333", "0,260", "0,292", "39"],
              ["vasc", "0,844", "0,818", "0,831", "32"],
              ["df", "0,450", "0,375", "0,409", "20"],
          ])
    p(doc, "Lectura:", bold=True)
    bullet(doc, "Solo mel mejora en test (0,743 → 0,788): el oversampling de melanoma sí tuvo efecto transferible.")
    bullet(doc, "bcc y akiec caen. akiec en test es 0,333 vs 0,487: un tercio de las queratosis actínicas "
                "que el modelo anterior detectaba ahora se le escapan.")
    bullet(doc, "El bkl se 'come' akiec (recall bkl 0,70 → 0,49): con solo 221 muestras de akiec, "
                "repetirlas ×2 confunde la clase con su vecina benigna.")

    # 5. Diagnóstico
    h(doc, "5. Diagnóstico: overfitting a la clase minoritaria", 1)
    p(doc, "El gap val BA 0,808 → test BA 0,628 (−0,18) no aparece en el modelo de producción "
           "(val 0,747 → test 0,708, −0,04). La diferencia es el boost ×2 a mel/akiec.")
    bullet(doc, "akiec tiene 221 imágenes de train. Con boost, cada época la ve ~2× más seguido. "
                "El modelo memoriza esas 221 imágenes (recall val alto) pero no generaliza (recall test bajo).")
    bullet(doc, "El 320 px no es el problema: da más detalle y ayuda a mel, pero amplifica el "
                "overfitting cuando la clase es minúscula.")
    p(doc, "Lección: el oversampling es efectivo cuando la clase tiene masa crítica (mel, 744 train). "
           "Con 221 muestras, el oversampling agresivo sobreajusta. La solución real para akiec es "
           "más datos o augmentation específica, no repetir las mismas 221 imágenes.", bold=True)

    # 6. Integración
    h(doc, "6. Prueba de integración end-to-end", 1)
    p(doc, "Prueba con el backend real (TeamClassifier → TimmClassifier), MC-Dropout 10 pasadas, "
           "sobre las 3 fotos de ejemplo:")
    table(doc,
          ["Imagen", "exp_ce_sampler (producción)", "exp_b0_320_oversample"],
          [
              ["lesion-1.jpg", "nv 0,731 · sin flags", "nv 0,771 · sin flags"],
              ["lesion-2.jpg", "mel 0,545 · flag mel", "mel 0,508 · flag mel"],
              ["lesion-3.jpg", "mel 0,623 · flag mel", "bcc 0,339 · flags mel+bcc"],
          ])
    p(doc, "Verificaciones (ambos pasan):", bold=True)
    bullet(doc, "Suma de probabilidades = 1,0 (contrato).")
    bullet(doc, "Incertidumbre MC-Dropout calculada.")
    bullet(doc, "Flags high_risk_flags coherentes con los umbrales de thresholds.json.")
    bullet(doc, "thresholds_loaded = True.")

    # 7. Comparativa global
    h(doc, "7. Tabla comparativa global (3 modelos)", 1)
    table(doc,
          ["Modelo", "Val BA", "Val F1", "Test BA", "Test F1", "Test recall mel/bcc/akiec"],
          [
              ["baseline (focal)", "0,766", "0,584", "—", "—", "—"],
              ["exp_ce_sampler", "0,747", "0,664", "0,708", "0,661", "0,743 / 0,787 / 0,487"],
              ["exp_b0_320_oversample", "0,808", "0,700", "0,628", "0,590", "0,788 / 0,721 / 0,333"],
          ])

    # 8. Recomendaciones
    h(doc, "8. Recomendaciones", 1)
    bullet(doc, "Producción: mantener exp_ce_sampler. Es el más estable y el de mejor test en "
                "balanced accuracy, F1 y akiec.")
    bullet(doc, "mel: el 320 px + oversampling mostró una mejora real (recall test 0,788). Vale un "
                "experimento que combine 320 px + oversampling solo de mel, sin tocar akiec.")
    bullet(doc, "akiec: no resolver con oversampling. Opciones por prioridad: augmentation específica "
                "(elastica, mixup), recopilar más imágenes de queratosis actínica, o agrupar akiec con "
                "bkl como 'queratosis' si la granularidad no es crítica clínicamente.")
    bullet(doc, "Umbral de screening: el modelo de producción logra recall mel 0,743 en test con "
                "precisión 0,40. Compromiso sensibilidad/precisión correcto para orientación, "
                "documentado explícitamente al usuario.")

    # 9. Artefactos
    h(doc, "9. Artefactos y reproducción", 1)
    code = doc.add_paragraph()
    run = code.add_run(
        "ml/experiments/exp_ce_sampler/            # producción\n"
        "  best.pt  thresholds.json  val_metrics.json  test_metrics_thresholds.json\n"
        "ml/experiments/exp_b0_320_oversample/     # experimento archivado\n"
        "  best.pt  thresholds.json  val_metrics.json  test_metrics_thresholds.json\n"
        "  curves.png  cm_val.png\n"
        "ml/data/cache320/                         # cache 320px (one-time)"
    )
    run.font.name = "Consolas"
    run.font.size = Pt(9)

    doc.save(OUT)
    print(f"written {OUT}")


if __name__ == "__main__":
    main()
