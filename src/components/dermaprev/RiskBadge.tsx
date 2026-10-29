import { cn } from "@/lib/utils";
import { RISK_LABEL, type Risk } from "@/lib/dermaprev-data";

const styles: Record<Risk, string> = {
  bajo: "bg-risk-low-soft text-risk-low",
  moderado: "bg-risk-mid-soft text-risk-mid",
  alto: "bg-risk-high-soft text-risk-high",
};

const dot: Record<Risk, string> = {
  bajo: "bg-risk-low",
  moderado: "bg-risk-mid",
  alto: "bg-risk-high",
};

export function RiskBadge({
  risk,
  short,
  className,
}: {
  risk: Risk;
  short?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        styles[risk],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", dot[risk])} />
      {short ? risk.charAt(0).toUpperCase() + risk.slice(1) : RISK_LABEL[risk]}
    </span>
  );
}

export const riskBar: Record<Risk, string> = dot;
export const riskSoft: Record<Risk, string> = {
  bajo: "bg-risk-low-soft",
  moderado: "bg-risk-mid-soft",
  alto: "bg-risk-high-soft",
};
export const riskText: Record<Risk, string> = {
  bajo: "text-risk-low",
  moderado: "text-risk-mid",
  alto: "text-risk-high",
};
