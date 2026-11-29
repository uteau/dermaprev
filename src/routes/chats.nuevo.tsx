import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Ban, Camera, Focus, ImagePlus, RotateCcw, Ruler, Sparkles, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatBody, ChatHeader } from "@/components/dermaprev/ChatThread";
import { AnalysisView } from "@/components/dermaprev/ResultCard";
import { LEVEL_ICON } from "@/components/dermaprev/RiskBadge";
import { meQuery } from "@/hooks/use-auth";
import { api, ApiError, type Analysis } from "@/lib/api";
import { prepareImage } from "@/lib/image";
import { SAMPLES } from "@/lib/samples";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/chats/nuevo")({
  head: () => ({
    meta: [
      { title: "Nuevo análisis · DermaPrev" },
      {
        name: "description",
        content: "Sube una foto de tu lunar o lesión y recibe una orientación.",
      },
      { property: "og:title", content: "Nuevo análisis · DermaPrev" },
      {
        property: "og:description",
        content: "Orientación preliminar a partir de una foto de la piel.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewAnalysis,
});

const TIMEOUT_MS = 20_000;
const TIMEOUT = "El análisis tardó demasiado. Inténtalo de nuevo.";
const SESSION = "Tu sesión caducó. Inicia sesión de nuevo.";

const TIPS = [
  { icon: Sun, text: "Luz natural, sin flash" },
  { icon: Ruler, text: "A 10–15 cm de distancia" },
  { icon: Focus, text: "Enfocada y nítida" },
  { icon: Ban, text: "Sin filtros ni maquillaje" },
];

type Photo = { blob: Blob; url: string };
type State =
  | { step: "pick"; error?: string }
  | ({ step: "preview" } & Photo)
  | ({ step: "sending" } & Photo)
  | ({ step: "error"; message: string; retry: boolean; session: boolean } & Photo)
  | ({ step: "done"; analysis: Analysis } & Photo);

class TimeoutError extends Error {}

export function NewAnalysis() {
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>({ step: "pick" });
  const sending = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, []);

  const showPhoto = (blob: Blob, url?: string) => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = url ? null : URL.createObjectURL(blob);
    setState({ step: "preview", blob, url: url ?? objectUrl.current! });
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      showPhoto(await prepareImage(file));
    } catch (e) {
      setState({ step: "pick", error: e instanceof Error ? e.message : String(e) });
    }
  };

  const onSample = async (src: string) => {
    try {
      const res = await fetch(src);
      showPhoto(await res.blob(), src);
    } catch {
      setState({ step: "pick", error: "No pudimos cargar la foto de ejemplo." });
    }
  };

  const reset = () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setState({ step: "pick" });
  };

  const send = async ({ blob, url }: Photo) => {
    if (sending.current) return; // doble clic: una sola petición
    sending.current = true;
    const controller = new AbortController();
    abort.current = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TimeoutError(TIMEOUT));
      }, TIMEOUT_MS);
    });
    setState({ step: "sending", blob, url });
    try {
      const analysis = await Promise.race([api.createAnalysis(blob, controller.signal), timeout]);
      if (!mounted.current) return;
      setState({ step: "done", blob, url, analysis });
      void queryClient.invalidateQueries({ queryKey: ["analyses"] });
    } catch (e) {
      if (!mounted.current) return;
      if (e instanceof ApiError && e.status === 401) {
        queryClient.setQueryData(meQuery.queryKey, null);
        setState({ step: "error", blob, url, message: SESSION, retry: false, session: true });
        return;
      }
      const transient =
        e instanceof TimeoutError || !(e instanceof ApiError) || e.status === 0 || e.status >= 500;
      const message = e instanceof Error && e.message ? e.message : TIMEOUT;
      setState({ step: "error", blob, url, message, retry: transient, session: false });
    } finally {
      clearTimeout(timer);
      sending.current = false;
      if (abort.current === controller) abort.current = null;
    }
  };

  const subtitle =
    state.step === "pick"
      ? "Paso 1 de 3 · Foto"
      : state.step === "done"
        ? "Paso 3 de 3 · Orientación"
        : "Paso 2 de 3 · Revisión";
  const progress = state.step === "pick" ? "w-1/3" : state.step === "done" ? "w-full" : "w-2/3";

  return (
    <>
      <ChatHeader title="Nuevo análisis" subtitle={subtitle} />
      <div className="h-1 bg-secondary">
        <div className={cn("h-full bg-primary transition-all duration-500", progress)} />
      </div>

      {state.step === "pick" ? (
        <UploadPanel error={state.error} onFile={onFile} onSample={onSample} />
      ) : (
        <ChatBody>
          <img
            src={state.url}
            alt="Foto de la lesión"
            className={cn(
              "mx-auto aspect-square w-full rounded-3xl object-cover shadow-soft",
              state.step === "done" ? "max-w-40" : "max-w-sm",
            )}
          />

          {state.step === "preview" && (
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" size="xl" onClick={reset}>
                Elegir otra
              </Button>
              <Button variant="hero" size="xl" onClick={() => send(state)}>
                Usar foto
              </Button>
            </div>
          )}

          {state.step === "sending" && (
            <div className="space-y-2 text-center">
              <div
                role="progressbar"
                aria-label="Analizando la foto"
                className="h-2 overflow-hidden rounded-full bg-secondary"
              >
                <div className="h-full animate-progress rounded-full bg-primary" />
              </div>
              <p className="text-sm text-muted-foreground">Analizando la foto…</p>
            </div>
          )}

          {state.step === "error" && (
            <div className="space-y-3 rounded-2xl border bg-card p-4 text-center shadow-soft">
              <p className="text-sm font-medium">{state.message}</p>
              {state.session ? (
                <Button asChild variant="hero" size="lg" className="w-full">
                  <Link to="/">Iniciar sesión</Link>
                </Button>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="outline" size="lg" onClick={reset}>
                    Elegir otra
                  </Button>
                  {state.retry && (
                    <Button size="lg" onClick={() => send(state)}>
                      <RotateCcw /> Reintentar
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {state.step === "done" && (
            <>
              <AnalysisView analysis={state.analysis} />
              <Button variant="outline" size="lg" onClick={reset}>
                <Camera /> Analizar otra foto
              </Button>
            </>
          )}
        </ChatBody>
      )}
    </>
  );
}

function UploadPanel({
  error,
  onFile,
  onSample,
}: {
  error?: string | undefined;
  onFile: (f?: File) => void;
  onSample: (src: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFile(e.target.files?.[0]);
    e.target.value = ""; // permite volver a elegir el mismo archivo
  };

  return (
    <div className="flex-1 overflow-y-auto bg-gradient-warm scrollbar-thin">
      <div className="mx-auto flex max-w-xl flex-col px-5 py-8 md:py-14">
        <h1 className="font-display text-4xl leading-tight md:text-5xl">Muéstranos la lesión</h1>
        <p className="mt-2 text-muted-foreground">
          Una foto clara nos ayuda a darte una orientación más precisa. Tu foto se analiza y no se
          guarda.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          aria-label="Elegir foto de la galería"
          onChange={pick}
        />
        <input
          ref={camRef}
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          hidden
          aria-label="Tomar foto con la cámara"
          onChange={pick}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            onFile(e.dataTransfer.files?.[0]);
          }}
          className={
            "relative mt-8 flex aspect-[4/3] flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-card p-6 text-center transition-colors " +
            (drag ? "border-primary bg-primary-soft" : "border-input")
          }
        >
          <span className="pointer-events-none absolute left-1/2 top-1/2 size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-primary/30" />
          <span className="relative flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Camera className="size-7" />
          </span>
          <p className="relative mt-4 font-semibold">Centra la lesión dentro del círculo</p>
          <p className="relative mt-1 hidden text-sm text-muted-foreground md:block">
            Arrastra una imagen JPG o PNG aquí o usa los botones
          </p>
        </div>

        {error && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-risk-high-soft px-4 py-3 text-sm text-risk-high"
          >
            {error}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="hero" size="xl" onClick={() => camRef.current?.click()}>
            <Camera /> Tomar foto
          </Button>
          <Button variant="outline" size="xl" onClick={() => fileRef.current?.click()}>
            <ImagePlus /> Galería
          </Button>
        </div>

        <div className="mt-6">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Sparkles className="size-3.5" /> Fotos de ejemplo
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {SAMPLES.map((s) => {
              const Icon = LEVEL_ICON[s.level];
              return (
                <button
                  key={s.level}
                  type="button"
                  onClick={() => onSample(s.src)}
                  className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-2 text-center text-xs font-medium transition-colors hover:border-primary"
                >
                  <img
                    src={s.src}
                    alt=""
                    className="aspect-square w-full rounded-xl object-cover"
                  />
                  <span className="flex items-center gap-1">
                    <Icon className="size-3.5 shrink-0" aria-hidden />
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Consejos para una buena foto
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {TIPS.map((t) => (
              <li
                key={t.text}
                className="flex items-center gap-2.5 rounded-xl border bg-card p-3 text-sm"
              >
                <t.icon className="size-4 shrink-0 text-primary" />
                {t.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
