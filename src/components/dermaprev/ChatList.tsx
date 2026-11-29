import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ChevronRight, LogOut, Search, UserRound } from "lucide-react";
import { api, type Analysis } from "@/lib/api";
import { useAuthUser } from "@/hooks/use-auth";
import { formatShort } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { LEVEL_ICON, LEVEL_LABEL, riskSoft, riskText } from "./RiskBadge";

const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

export function ChatList() {
  const [q, setQ] = useState("");
  const { name } = useAuthUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const analyses = useQuery({ queryKey: ["analyses"], queryFn: () => api.listAnalyses() });
  const firstName = name.split(" ")[0];
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const signOut = async () => {
    await queryClient.cancelQueries();
    try {
      await api.logout();
    } catch {
      // sin conexión: igual se olvida la sesión en el navegador
    }
    queryClient.clear();
    navigate({ to: "/", replace: true });
  };

  const { recent, older, total } = useMemo(() => {
    const term = q.trim().toLowerCase();
    const all = analyses.data ?? [];
    const found = all.filter((a) => a.top.name.toLowerCase().includes(term));
    const cutoff = Date.now() - RECENT_MS;
    return {
      recent: found.filter((a) => new Date(a.createdAt).getTime() >= cutoff),
      older: found.filter((a) => new Date(a.createdAt).getTime() < cutoff),
      total: all.length,
    };
  }, [analyses.data, q]);

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <Logo />
        <Link
          to="/perfil"
          aria-label="Mi perfil"
          title="Mi perfil"
          className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
        >
          {initials || <UserRound className="size-4" />}
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin px-5 pb-6">
        <p className="mt-3 font-display text-3xl leading-tight md:hidden">
          Hola{firstName ? `, ${firstName}` : ""}
        </p>
        <p className="text-sm text-muted-foreground md:hidden">¿Qué quieres revisar hoy?</p>

        <Link
          to="/chats/nuevo"
          className="group mt-5 flex items-center gap-4 rounded-2xl bg-gradient-brand p-4 text-primary-foreground shadow-glow transition-transform active:scale-[0.99]"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15">
            <Camera className="size-6" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Nuevo análisis</span>
            <span className="block text-sm text-primary-foreground/75">
              Toma o sube una foto de la lesión
            </span>
          </span>
          <ChevronRight className="size-5 transition-transform group-hover:translate-x-0.5" />
        </Link>

        {total > 0 && (
          <div className="relative mt-5">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por categoría"
              aria-label="Buscar por categoría"
              className="h-11 w-full rounded-xl border border-input bg-card pl-10 pr-4 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary-soft"
            />
          </div>
        )}

        {analyses.isPending ? (
          <p className="mt-10 text-center text-sm text-muted-foreground">Cargando historial…</p>
        ) : analyses.isError ? (
          <div className="mt-10 text-center text-sm">
            <p className="text-muted-foreground">{analyses.error.message}</p>
            <button
              type="button"
              onClick={() => analyses.refetch()}
              className="mt-2 font-semibold text-primary hover:underline"
            >
              Reintentar
            </button>
          </div>
        ) : total === 0 ? (
          <p className="mt-10 text-center text-sm text-muted-foreground">Aún no tienes análisis.</p>
        ) : (
          <>
            {recent.length > 0 && <Group title="Recientes" items={recent} />}
            {older.length > 0 && <Group title="Anteriores" items={older} />}
            {recent.length + older.length === 0 && (
              <p className="mt-10 text-center text-sm text-muted-foreground">Sin resultados.</p>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-between border-t px-5 py-3">
        <Link
          to="/perfil"
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <UserRound className="size-4" /> Mi perfil
        </Link>
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <LogOut className="size-4" /> Cerrar sesión
        </button>
      </div>
    </div>
  );
}

function Group({ title, items }: { title: string; items: Analysis[] }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      <ul className="space-y-1">
        {items.map((a) => {
          const Icon = LEVEL_ICON[a.level];
          return (
            <li key={a.id}>
              <Link
                to="/chats/$chatId"
                params={{ chatId: a.id }}
                className="flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-sidebar-accent"
                activeProps={{ className: "bg-card shadow-soft hover:bg-card" }}
              >
                <span
                  className={cn(
                    "flex size-12 shrink-0 items-center justify-center rounded-xl",
                    riskSoft[a.level],
                    riskText[a.level],
                  )}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{a.top.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatShort(a.createdAt)}
                    </span>
                  </span>
                  <span className={cn("block text-xs font-semibold", riskText[a.level])}>
                    {LEVEL_LABEL[a.level]}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {a.recommendation.text}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
