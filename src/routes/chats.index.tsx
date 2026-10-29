import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, MessageCircleQuestion, ScanSearch, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/chats/")({
  head: () => ({
    meta: [
      { title: "Mis consultas · DermaPrev" },
      { name: "description", content: "Revisa tus consultas de lunares y lesiones de piel, nuevas o antiguas." },
      { property: "og:title", content: "Mis consultas · DermaPrev" },
      { property: "og:description", content: "Historial de análisis de piel y seguimientos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ChatsHome,
});

const STEPS = [
  { icon: Camera, title: "Toma una foto", text: "Con buena luz, a 10–15 cm de la lesión." },
  { icon: MessageCircleQuestion, title: "Responde 4 preguntas", text: "Ubicación, antigüedad, cambios y síntomas." },
  { icon: ScanSearch, title: "Recibe una orientación", text: "Nivel de riesgo y criterios ABCDE." },
  { icon: ClipboardCheck, title: "Haz seguimiento", text: "Compara fotos y comparte con tu médico." },
];

function ChatsHome() {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-gradient-warm p-10">
      <div className="max-w-lg text-center">
        <p className="font-display text-5xl leading-tight">¿Qué quieres revisar hoy?</p>
        <p className="mt-3 text-muted-foreground">
          Selecciona una consulta de la lista o inicia una nueva con una foto.
        </p>
        <Button asChild variant="hero" size="xl" className="mt-8">
          <Link to="/chats/nuevo">
            <Camera /> Nueva consulta
          </Link>
        </Button>
      </div>
      <div className="mt-14 grid w-full max-w-3xl grid-cols-2 gap-3 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <div key={s.title} className="rounded-2xl border bg-card p-4 shadow-soft">
            <div className="flex items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <s.icon className="size-4" />
              </span>
              <span className="font-display text-2xl text-muted-foreground/50">0{i + 1}</span>
            </div>
            <p className="mt-3 text-sm font-semibold">{s.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
