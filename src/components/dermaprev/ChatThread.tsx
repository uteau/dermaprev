import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { Level } from "@/lib/api";
import { LogoMark } from "./Logo";
import { RiskBadge } from "./RiskBadge";

/** Encabezado de la columna principal: volver (móvil), título y nivel. */
export function ChatHeader({
  title,
  subtitle,
  level,
}: {
  title: string;
  subtitle: string;
  level?: Level | undefined;
}) {
  return (
    <header className="flex items-center gap-3 border-b bg-background/85 px-3 py-3 backdrop-blur md:px-6">
      <Link
        to="/chats"
        aria-label="Volver"
        className="rounded-xl p-2 text-foreground hover:bg-secondary md:hidden"
      >
        <ArrowLeft className="size-5" />
      </Link>
      <LogoMark className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold leading-tight">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {level && <RiskBadge level={level} />}
    </header>
  );
}

/** Columna desplazable con el contenido del análisis. */
export function ChatBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin">
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6 md:px-8">{children}</div>
    </div>
  );
}
