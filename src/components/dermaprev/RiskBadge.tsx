import { OctagonAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Level } from "@/lib/api";

export const LEVEL_LABEL: Record<Level, string> = {
  bajo: "Riesgo bajo",
  medio: "Riesgo medio",
  alto: "Riesgo alto",
};

export const LEVEL_ICON: Record<Level, LucideIcon> = {
  bajo: ShieldCheck,
  medio: TriangleAlert,
  alto: OctagonAlert,
};

export const riskBar: Record<Level, string> = {
  bajo: "bg-risk-low",
  medio: "bg-risk-mid",
  alto: "bg-risk-high",
};
export const riskSoft: Record<Level, string> = {
  bajo: "bg-risk-low-soft",
  medio: "bg-risk-mid-soft",
  alto: "bg-risk-high-soft",
};
export const riskText: Record<Level, string> = {
  bajo: "text-risk-low",
  medio: "text-risk-mid",
  alto: "text-risk-high",
};

/** Nivel con ícono y texto, para no depender solo del color. */
export function RiskBadge({ level, className }: { level: Level; className?: string }) {
  const Icon = LEVEL_ICON[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        riskSoft[level],
        riskText[level],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {LEVEL_LABEL[level]}
    </span>
  );
}
