import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuthUser } from "@/hooks/use-auth";
import { Bell, Camera, ChevronRight, LogOut, Search, CalendarClock, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { CHATS, type ChatStatus } from "@/lib/dermaprev-data";
import { Logo } from "./Logo";
import { riskBar } from "./RiskBadge";

const FILTERS: { id: "todas" | ChatStatus; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "activa", label: "Activas" },
  { id: "seguimiento", label: "Seguimiento" },
  { id: "cerrada", label: "Cerradas" },
];

export function ChatList() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("todas");
  const [q, setQ] = useState("");
  const { name } = useAuthUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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

  const chats = useMemo(
    () =>
      CHATS.filter((c) => (filter === "todas" ? true : c.status === filter)).filter((c) =>
        (c.title + c.bodyPart).toLowerCase().includes(q.toLowerCase()),
      ),
    [filter, q],
  );
  const recent = chats.filter((c) => c.dateLabel === "Hoy" || c.dateLabel === "Ayer");
  const older = chats.filter((c) => !recent.includes(c));

  return (
    <div className="flex h-full w-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <Logo />
        <div className="flex items-center gap-1">
          <button
            aria-label="Notificaciones"
            className="relative rounded-xl p-2 text-muted-foreground hover:bg-secondary"
          >
            <Bell className="size-5" />
            <span className="absolute right-2 top-2 size-2 rounded-full bg-risk-high ring-2 ring-sidebar" />
          </button>
          <Link
            to="/perfil"
            aria-label="Mi perfil"
            title="Mi perfil"
            className="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
          >
            {initials || <UserRound className="size-4" />}
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin px-5 pb-6">
        <p className="mt-3 font-display text-3xl leading-tight md:hidden">
          Hola{firstName ? `, ${firstName}` : ""}
        </p>
        <p className="text-sm text-muted-foreground md:hidden">¿Qué quieres revisar hoy?</p>

        {/* Nueva consulta */}
        <Link
          to="/chats/nuevo"
          className="group mt-5 flex items-center gap-4 rounded-2xl bg-gradient-brand p-4 text-primary-foreground shadow-glow transition-transform active:scale-[0.99]"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15">
            <Camera className="size-6" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Nueva consulta</span>
            <span className="block text-sm text-primary-foreground/75">
              Toma o sube una foto de la lesión
            </span>
          </span>
          <ChevronRight className="size-5 transition-transform group-hover:translate-x-0.5" />
        </Link>

        {/* Buscador */}
        <div className="relative mt-5">
          <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar consultas"
            className="h-11 w-full rounded-xl border border-input bg-card pl-10 pr-4 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary-soft"
          />
        </div>

        {/* Filtros */}
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 scrollbar-thin">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                filter === f.id
                  ? "border-foreground bg-foreground text-background"
                  : "border-input bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {recent.length > 0 && <Group title="Recientes" chats={recent} />}
        {older.length > 0 && <Group title="Anteriores" chats={older} />}
        {chats.length === 0 && (
          <p className="mt-10 text-center text-sm text-muted-foreground">Sin resultados.</p>
        )}

        {/* Recordatorio */}
        <div className="mt-6 flex items-center gap-3 rounded-2xl border border-dashed bg-card p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <CalendarClock className="size-5" />
          </span>
          <div className="text-sm">
            <p className="font-semibold">Próximo control</p>
            <p className="text-muted-foreground">Antebrazo izquierdo · 12 de enero</p>
          </div>
        </div>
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

function Group({ title, chats }: { title: string; chats: typeof CHATS }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      <ul className="space-y-1">
        {chats.map((c) => (
          <li key={c.id}>
            <Link
              to="/chats/$chatId"
              params={{ chatId: c.id }}
              className="flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-sidebar-accent"
              activeProps={{ className: "bg-card shadow-soft hover:bg-card" }}
            >
              <span className="relative shrink-0">
                <img
                  src={c.image}
                  alt=""
                  loading="lazy"
                  width={56}
                  height={56}
                  className="size-14 rounded-xl object-cover"
                />
                <span
                  className={cn(
                    "absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full ring-2 ring-sidebar",
                    riskBar[c.risk],
                  )}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{c.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{c.updated}</span>
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-muted-foreground">{c.lastMessage}</span>
                  {c.unread ? (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                      {c.unread}
                    </span>
                  ) : null}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
