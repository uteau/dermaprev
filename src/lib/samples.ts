import lesion1 from "@/assets/lesion-1.jpg";
import lesion2 from "@/assets/lesion-2.jpg";
import lesion3 from "@/assets/lesion-3.jpg";
import type { Level } from "@/lib/api";

/** Fotos de ejemplo. Con el clasificador de prueba dan siempre este nivel. */
export const SAMPLES: { level: Level; src: string; label: string }[] = [
  { level: "bajo", src: lesion1, label: "Ejemplo: riesgo bajo" },
  { level: "medio", src: lesion3, label: "Ejemplo: riesgo medio" },
  { level: "alto", src: lesion2, label: "Ejemplo: riesgo alto" },
];
