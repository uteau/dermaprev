import { OctagonAlert, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Analysis } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Aviso destacado (RF-10) para los niveles medio y alto. */
export function ConsultWarning({
  analysis,
  onConfirm,
}: {
  analysis: Analysis;
  onConfirm?: (() => void) | undefined;
}) {
  if (analysis.level === "bajo") return null;
  const high = analysis.level === "alto";
  const Icon = high ? OctagonAlert : TriangleAlert;

  return (
    <div
      role="alert"
      data-level={analysis.level}
      className={cn(
        "rounded-3xl border-2 p-5 shadow-soft",
        high ? "border-risk-high bg-risk-high-soft" : "border-risk-mid bg-risk-mid-soft",
      )}
    >
      <div className="flex gap-3">
        <Icon
          className={cn("mt-0.5 size-6 shrink-0", high ? "text-risk-high" : "text-risk-mid")}
          aria-hidden
        />
        <div>
          <p className="font-semibold">
            {high ? "Riesgo alto: consulta a la brevedad" : "Riesgo medio: conviene una evaluación"}
          </p>
          <p className="mt-1 text-sm leading-relaxed">
            Acude a tu centro de salud (CESFAM o consulta médica). Si tienes dudas, llama a Salud
            Responde:{" "}
            <a href="tel:6003607777" className="font-semibold underline">
              600 360 7777
            </a>
            .
          </p>
        </div>
      </div>
      {high && onConfirm && (
        <Button className="mt-4 w-full" size="lg" onClick={onConfirm}>
          Entendido
        </Button>
      )}
    </div>
  );
}
