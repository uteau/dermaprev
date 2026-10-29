import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Camera, Focus, ImagePlus, Ruler, Sparkles, Sun, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatHeader, ChatThread, Composer } from "@/components/dermaprev/ChatThread";
import { buildResult, question, QUESTIONS, SAMPLE_IMAGE, type Message, type Risk } from "@/lib/dermaprev-data";
import { nowTime } from "@/lib/time";

export const Route = createFileRoute("/chats/nuevo")({
  head: () => ({
    meta: [
      { title: "Nueva consulta · DermaPrev" },
      { name: "description", content: "Sube una foto de tu lunar o lesión y responde unas preguntas breves." },
      { property: "og:title", content: "Nueva consulta · DermaPrev" },
      { property: "og:description", content: "Analiza una lesión de piel a partir de una foto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewChat,
});

const TIPS = [
  { icon: Sun, text: "Luz natural, sin flash" },
  { icon: Ruler, text: "A 10–15 cm de distancia" },
  { icon: Focus, text: "Enfocada y nítida" },
  { icon: Ban, text: "Sin filtros ni maquillaje" },
];

function NewChat() {
  const [photo, setPhoto] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [risk, setRisk] = useState<Risk | undefined>();
  const done = !!risk;

  const push = (m: Message) => setMessages((prev) => [...prev, m]);

  const askQuestion = (i: number) => {
    const q = question(i);
    push({ id: `q${i}`, role: "assistant", kind: "question", ...q, time: nowTime() });
  };

  const start = (url: string) => {
    setPhoto(url);
    const id = "photo";
    push({ id, role: "user", kind: "photo", image: url, time: nowTime() });
    setScanningId(id);
    setTyping("Analizando imagen");
    setTimeout(() => {
      setScanningId(null);
      setTyping(null);
      push({
        id: "intro",
        role: "assistant",
        kind: "text",
        text: "Imagen recibida: buena nitidez e iluminación. Detecté una lesión pigmentada. Para afinar el análisis, responde estas preguntas breves.",
        time: nowTime(),
      });
      setTimeout(() => askQuestion(0), 500);
    }, 2400);
  };

  const onAnswer = (id: string, option: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id && m.kind === "question" ? { ...m, answer: option } : m)),
    );
    const next = [...answers, option];
    setAnswers(next);
    if (next.length < QUESTIONS.length) {
      setTyping("");
      setTimeout(() => {
        setTyping(null);
        askQuestion(next.length);
      }, 700);
    } else {
      setTyping("Generando resultado");
      setTimeout(() => {
        setTyping(null);
        const result = buildResult(next);
        setRisk(result.risk);
        push({ id: "result", role: "assistant", kind: "result", image: photo ?? SAMPLE_IMAGE, result, time: nowTime() });
        push({
          id: "after",
          role: "assistant",
          kind: "text",
          text: "¿Tienes alguna duda sobre el resultado? Puedes escribirme o subir otra foto desde otro ángulo.",
          time: nowTime(),
        });
      }, 1800);
    }
  };

  return (
    <>
      <ChatHeader
        title="Nueva consulta"
        subtitle={
          !photo
            ? "Paso 1 de 3 · Foto"
            : !done
              ? `Paso 2 de 3 · Preguntas (${answers.length}/${QUESTIONS.length})`
              : "Paso 3 de 3 · Resultado"
        }
        image={photo ?? undefined}
        risk={risk}
      />
      {!photo && (
        <div className="h-1 bg-secondary">
          <div className="h-full w-1/3 bg-primary" />
        </div>
      )}
      {photo && (
        <div className="h-1 bg-secondary">
          <div
            className="h-full bg-primary transition-all duration-500"
            style={{ width: done ? "100%" : `${33 + (answers.length / QUESTIONS.length) * 50}%` }}
          />
        </div>
      )}

      {!photo ? (
        <UploadPanel onPhoto={start} />
      ) : (
        <ChatThread
          messages={messages}
          typing={typing !== null}
          typingLabel={typing ?? undefined}
          scanningId={scanningId}
          onAnswer={onAnswer}
          totalQuestions={QUESTIONS.length}
        />
      )}

      {photo && (
        <Composer
          disabled={!done}
          placeholder={done ? "Escribe una pregunta…" : "Responde con las opciones de arriba"}
          onSend={(text) => {
            push({ id: crypto.randomUUID(), role: "user", kind: "text", text, time: nowTime() });
            setTyping("");
            setTimeout(() => {
              setTyping(null);
              push({
                id: crypto.randomUUID(),
                role: "assistant",
                kind: "text",
                text: "Buena pregunta. Recuerda que este resultado es orientativo: lo más seguro es mostrar esta consulta a un dermatólogo. Puedes descargar el informe y llevarlo a tu cita.",
                time: nowTime(),
              });
            }, 1300);
          }}
          onPhoto={(url) =>
            push({ id: crypto.randomUUID(), role: "user", kind: "photo", image: url, time: nowTime() })
          }
        />
      )}
    </>
  );
}

function UploadPanel({ onPhoto }: { onPhoto: (url: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  const handle = (f?: File) => f && onPhoto(URL.createObjectURL(f));

  return (
    <div className="flex-1 overflow-y-auto bg-gradient-warm scrollbar-thin">
      <div className="mx-auto flex max-w-xl flex-col px-5 py-8 md:py-14">
        <h1 className="font-display text-4xl leading-tight md:text-5xl">Muéstranos la lesión</h1>
        <p className="mt-2 text-muted-foreground">
          Una foto clara nos ayuda a darte una orientación más precisa.
        </p>

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handle(e.target.files?.[0])} />
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => handle(e.target.files?.[0])}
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
            handle(e.dataTransfer.files?.[0]);
          }}
          className={
            "relative mt-8 flex aspect-[4/3] flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-card p-6 text-center transition-colors " +
            (drag ? "border-primary bg-primary-soft" : "border-input")
          }
        >
          {/* Guía de encuadre */}
          <span className="pointer-events-none absolute left-1/2 top-1/2 size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-primary/30" />
          <span className="relative flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Camera className="size-7" />
          </span>
          <p className="relative mt-4 font-semibold">Centra la lesión dentro del círculo</p>
          <p className="relative mt-1 hidden text-sm text-muted-foreground md:block">
            Arrastra una imagen aquí o usa los botones
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="hero" size="xl" onClick={() => camRef.current?.click()}>
            <Camera /> Tomar foto
          </Button>
          <Button variant="outline" size="xl" onClick={() => fileRef.current?.click()}>
            <ImagePlus /> Galería
          </Button>
        </div>
        <Button variant="link" className="mt-2 self-center" onClick={() => onPhoto(SAMPLE_IMAGE)}>
          <Sparkles /> Probar con una foto de ejemplo
        </Button>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Consejos para una buena foto
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2">
            {TIPS.map((t) => (
              <li key={t.text} className="flex items-center gap-2.5 rounded-xl border bg-card p-3 text-sm">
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
