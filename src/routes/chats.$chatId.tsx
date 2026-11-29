import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ChatBody, ChatHeader } from "@/components/dermaprev/ChatThread";
import { AnalysisView } from "@/components/dermaprev/ResultCard";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/time";

export const Route = createFileRoute("/chats/$chatId")({
  head: () => ({
    meta: [
      { title: "Análisis · DermaPrev" },
      { name: "description", content: "Resultado guardado de un análisis de piel." },
      { property: "og:title", content: "Análisis · DermaPrev" },
      { property: "og:type", content: "article" },
    ],
  }),
  component: AnalysisPage,
});

function AnalysisPage() {
  const { chatId } = Route.useParams();
  const query = useQuery({
    queryKey: ["analyses", chatId],
    queryFn: () => api.getAnalysis(chatId),
    retry: (count, e) => !(e instanceof ApiError && e.status < 500) && count < 2,
  });

  if (query.isPending) {
    return (
      <>
        <ChatHeader title="Análisis" subtitle="Cargando…" />
        <ChatBody>
          <p className="text-center text-sm text-muted-foreground">Cargando el análisis…</p>
        </ChatBody>
      </>
    );
  }

  if (query.isError) {
    const status = query.error instanceof ApiError ? query.error.status : 0;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="font-display text-3xl">
          {status === 404
            ? "Análisis no encontrado"
            : status === 401
              ? "Tu sesión caducó. Inicia sesión de nuevo."
              : query.error.message}
        </p>
        {status === 401 ? (
          <Link to="/" className="text-sm font-semibold text-primary hover:underline">
            Iniciar sesión
          </Link>
        ) : status === 404 ? (
          <Link to="/chats" className="text-sm font-semibold text-primary hover:underline">
            Volver a mis análisis
          </Link>
        ) : (
          <Button variant="outline" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        )}
      </div>
    );
  }

  const a = query.data;
  return (
    <>
      <ChatHeader title={a.top.name} subtitle={formatDate(a.createdAt)} />
      <ChatBody>
        <AnalysisView key={a.id} analysis={a} />
      </ChatBody>
    </>
  );
}
