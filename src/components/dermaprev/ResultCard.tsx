import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Stethoscope } from "lucide-react";
import { api, type Analysis } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ConsultWarning } from "./ConsultWarning";
import { LEVEL_ICON, RiskBadge, riskBar, riskSoft, riskText } from "./RiskBadge";

const pct = (n: number) => `${Math.round(n * 100)} %`;

export function modelMark(model: Analysis["model"]): string {
  switch (model.kind) {
    case "demo":
      return "Clasificador de prueba: resultado simulado";
    case "provisional":
      return "Modelo público provisional, no entrenado por el equipo";
    case "team":
      return `Modelo DermaPrev ${model.name}`;
  }
}

export function ResultCard({ analysis }: { analysis: Analysis }) {
  const { level, top } = analysis;
  const Icon = LEVEL_ICON[level];
  const probabilities = [...analysis.probabilities].sort((a, b) => b.probability - a.probability);

  return (
    <article className="overflow-hidden rounded-3xl border bg-card shadow-float">
      <div className={cn("flex gap-4 p-4 md:p-5", riskSoft[level])}>
        <span
          className={cn(
            "flex size-14 shrink-0 items-center justify-center rounded-2xl bg-card",
            riskText[level],
          )}
        >
          <Icon className="size-7" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Resultado del análisis
          </p>
          <h3 className="mt-1 font-display text-2xl leading-tight md:text-3xl">{top.name}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <RiskBadge level={level} className="bg-card" />
            <span className="text-xs text-muted-foreground">Confianza {pct(top.confidence)}</span>
          </div>
        </div>
      </div>

      <div className="space-y-5 p-4 md:p-5">
        <div>
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Probabilidad por categoría
          </p>
          <ul className="space-y-2.5">
            {probabilities.map((p, i) => (
              <li key={p.label}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span className={cn(i === 0 && "font-semibold")}>{p.name}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      i === 0 ? riskText[level] : "text-muted-foreground",
                    )}
                  >
                    {pct(p.probability)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      i === 0 ? riskBar[level] : "bg-muted-foreground/30",
                    )}
                    style={{ width: `${Math.round(p.probability * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex gap-3 rounded-2xl bg-primary-soft p-3.5">
          <Stethoscope className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-primary">Recomendación</p>
            <p className="text-sm text-foreground">{analysis.recommendation.text}</p>
          </div>
        </div>

        <p className="flex items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <FlaskConical className="size-4 shrink-0" aria-hidden />
          <span>{modelMark(analysis.model)}</span>
        </p>
      </div>
    </article>
  );
}

/**
 * Aviso y resultado de un análisis. En nivel alto sin confirmar, el resultado
 * queda oculto hasta pulsar "Entendido". Registra la visualización y la
 * confirmación en el servidor.
 */
export function AnalysisView({ analysis }: { analysis: Analysis }) {
  const queryClient = useQueryClient();
  const mustConfirm = analysis.level === "alto" && !analysis.warning.confirmedAt;
  const [confirmed, setConfirmed] = useState(!mustConfirm);
  const reported = useRef<string | null>(null);

  useEffect(() => {
    if (analysis.level === "bajo" || analysis.warning.shownAt || reported.current === analysis.id)
      return;
    reported.current = analysis.id;
    api.reportWarning(analysis.id, "shown").catch(() => {
      // registrar la visualización no debe impedir ver el aviso
    });
  }, [analysis]);

  const confirm = () => {
    setConfirmed(true);
    api
      .reportWarning(analysis.id, "confirmed")
      .then(() => queryClient.invalidateQueries({ queryKey: ["analyses"] }))
      .catch(() => {});
  };

  return (
    <div className="flex flex-col gap-4">
      <ConsultWarning analysis={analysis} onConfirm={confirmed ? undefined : confirm} />
      {confirmed && <ResultCard analysis={analysis} />}
    </div>
  );
}
