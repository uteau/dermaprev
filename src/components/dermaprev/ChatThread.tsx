import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Camera,
  Download,
  ImagePlus,
  Info,
  MoreVertical,
  SendHorizontal,
  Share2,
  Stethoscope,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { DiagnosisResult, Message, Risk } from "@/lib/dermaprev-data";
import { LogoMark } from "./Logo";
import { RiskBadge, riskBar, riskSoft, riskText } from "./RiskBadge";

/* ---------- Header ---------- */

export function ChatHeader({
  title,
  subtitle,
  image,
  risk,
}: {
  title: string;
  subtitle: string;
  image?: string | undefined;
  risk?: Risk | undefined;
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
      {image ? (
        <img src={image} alt="" width={40} height={40} className="size-10 rounded-xl object-cover" />
      ) : (
        <LogoMark className="size-10" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold leading-tight">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {risk && <RiskBadge risk={risk} short className="sm:hidden" />}
      {risk && <RiskBadge risk={risk} className="hidden sm:inline-flex" />}
      <Button variant="outline" size="sm" className="hidden lg:inline-flex">
        <Share2 /> Compartir con médico
      </Button>
      <button aria-label="Más opciones" className="rounded-xl p-2 text-muted-foreground hover:bg-secondary">
        <MoreVertical className="size-5" />
      </button>
    </header>
  );
}

/* ---------- Thread ---------- */

export function ChatThread({
  messages,
  typing,
  typingLabel,
  scanningId,
  onAnswer,
  totalQuestions,
  children,
}: {
  messages: Message[];
  typing?: boolean;
  typingLabel?: string | undefined;
  scanningId?: string | null;
  onAnswer?: ((messageId: string, option: string) => void) | undefined;
  totalQuestions?: number;
  children?: ReactNode;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing]);

  let qIndex = 0;

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 md:px-8">
        {children}
        {messages.length > 0 && (
          <div className="mx-auto flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-[11px] text-muted-foreground">
            <Info className="size-3" /> Orientación preliminar, no reemplaza a un dermatólogo
          </div>
        )}
        {messages.map((m) => {
          if (m.kind === "question") qIndex += 1;
          return (
            <MessageItem
              key={m.id}
              m={m}
              scanning={scanningId === m.id}
              onAnswer={onAnswer}
              qLabel={
                m.kind === "question" && totalQuestions
                  ? `Pregunta ${qIndex} de ${totalQuestions}`
                  : undefined
              }
            />
          );
        })}
        {typing && <Typing label={typingLabel} />}
        <div ref={endRef} />
      </div>
    </div>
  );
}

function AssistantRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <LogoMark className="size-7 shrink-0 rounded-lg shadow-none" />
      <div className="min-w-0 max-w-[85%] md:max-w-[75%]">{children}</div>
    </div>
  );
}

function UserRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="max-w-[85%] md:max-w-[70%]">{children}</div>
    </div>
  );
}

function Time({ t, right }: { t: string; right?: boolean }) {
  return (
    <p className={cn("mt-1 px-1 text-[11px] text-muted-foreground", right && "text-right")}>{t}</p>
  );
}

function MessageItem({
  m,
  scanning,
  onAnswer,
  qLabel,
}: {
  m: Message;
  scanning?: boolean;
  onAnswer?: ((id: string, o: string) => void) | undefined;
  qLabel?: string | undefined;
}) {
  if (m.kind === "photo") {
    return (
      <UserRow>
        <div className="overflow-hidden rounded-3xl rounded-br-lg bg-primary shadow-soft">
          <div className="relative">
            <img
              src={m.image}
              alt="Foto de la lesión"
              width={360}
              height={360}
              className="aspect-square w-64 object-cover md:w-80"
            />
            {scanning && (
              <>
                <div className="absolute inset-0 bg-overlay/30" />
                <div className="absolute inset-x-4 h-0.5 animate-scan rounded-full bg-primary-foreground shadow-glow" />
                <span className="absolute bottom-3 left-3 rounded-full bg-overlay px-3 py-1 text-xs font-medium text-overlay-foreground">
                  Analizando imagen…
                </span>
              </>
            )}
          </div>
          {m.caption && <p className="px-4 py-3 text-sm text-primary-foreground">{m.caption}</p>}
        </div>
        <Time t={m.time} right />
      </UserRow>
    );
  }

  if (m.kind === "text") {
    return m.role === "user" ? (
      <UserRow>
        <p className="rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-relaxed text-primary-foreground">
          {m.text}
        </p>
        <Time t={m.time} right />
      </UserRow>
    ) : (
      <AssistantRow>
        <p className="rounded-2xl rounded-bl-md border bg-card px-4 py-2.5 text-[15px] leading-relaxed shadow-soft">
          {m.text}
        </p>
        <Time t={m.time} />
      </AssistantRow>
    );
  }

  if (m.kind === "question") {
    return (
      <>
        <AssistantRow>
          <div className="rounded-2xl rounded-bl-md border bg-card px-4 py-3 shadow-soft">
            {qLabel && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                {qLabel}
              </p>
            )}
            <p className="mt-0.5 text-[15px] font-medium leading-snug">{m.question}</p>
            {m.hint && <p className="mt-1 text-xs text-muted-foreground">{m.hint}</p>}
            {!m.answer && (
              <div className="mt-3 flex flex-wrap gap-2">
                {m.options.map((o) => (
                  <Button key={o} variant="chip" size="sm" onClick={() => onAnswer?.(m.id, o)}>
                    {o}
                  </Button>
                ))}
              </div>
            )}
          </div>
          {!m.answer && <Time t={m.time} />}
        </AssistantRow>
        {m.answer && (
          <UserRow>
            <p className="rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] text-primary-foreground">
              {m.answer}
            </p>
          </UserRow>
        )}
      </>
    );
  }

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-500 md:pl-9">
      <ResultCard result={m.result} image={m.image} />
      <Time t={m.time} />
    </div>
  );
}

function Typing({ label }: { label?: string | undefined }) {
  return (
    <AssistantRow>
      <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border bg-card px-4 py-3 shadow-soft">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-1.5 animate-typing rounded-full bg-primary"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </span>
        {label && <span className="text-xs text-muted-foreground">{label}</span>}
      </div>
    </AssistantRow>
  );
}

/* ---------- Result ---------- */

export function ResultCard({ result, image }: { result: DiagnosisResult; image: string }) {
  return (
    <article className="overflow-hidden rounded-3xl border bg-card shadow-float">
      <div className={cn("flex gap-4 p-4 md:p-5", riskSoft[result.risk])}>
        <div className="relative shrink-0">
          <img
            src={image}
            alt="Zona analizada"
            width={96}
            height={96}
            className="size-20 rounded-2xl object-cover md:size-24"
          />
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="absolute size-10 animate-pulse-ring rounded-full border-2 border-primary-foreground" />
            <span className="size-10 rounded-full border-2 border-dashed border-primary-foreground" />
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Resultado del análisis
          </p>
          <h3 className="mt-1 font-display text-2xl leading-tight md:text-3xl">{result.headline}</h3>
          <RiskBadge risk={result.risk} className="mt-2 bg-card" />
        </div>
      </div>

      <div className="space-y-5 p-4 md:p-5">
        <p className="text-sm leading-relaxed text-muted-foreground">{result.summary}</p>

        <div>
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Posibles diagnósticos
          </p>
          <ul className="space-y-2.5">
            {result.probabilities.map((p, i) => (
              <li key={p.label}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className={cn(i === 0 && "font-semibold")}>{p.label}</span>
                  <span className={cn("tabular-nums", i === 0 ? riskText[result.risk] : "text-muted-foreground")}>
                    {p.value}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn("h-full rounded-full", i === 0 ? riskBar[result.risk] : "bg-muted-foreground/30")}
                    style={{ width: `${p.value}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Criterios ABCDE
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {result.abcde.map((a) => (
              <div
                key={a.key}
                className={cn(
                  "rounded-xl border p-2 text-center",
                  a.flag ? "border-transparent bg-risk-high-soft" : "bg-background",
                )}
              >
                <p className={cn("font-display text-2xl leading-none", a.flag ? "text-risk-high" : "text-risk-low")}>
                  {a.key}
                </p>
                <p className="mt-1 truncate text-[10px] font-medium text-muted-foreground">{a.label}</p>
                <p className="hidden truncate text-[10px] sm:block">{a.value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-3 rounded-2xl bg-primary-soft p-3.5">
          <Stethoscope className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="text-sm font-semibold text-primary">Recomendación</p>
            <p className="text-sm text-foreground">{result.recommendation}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="w-full sm:flex-1">
            <Stethoscope /> Buscar dermatólogo
          </Button>
          <Button variant="outline" className="w-full sm:flex-1">
            <Download /> Descargar informe
          </Button>
        </div>
      </div>
    </article>
  );
}

/* ---------- Composer ---------- */

export function Composer({
  onSend,
  onPhoto,
  disabled,
  placeholder = "Escribe una pregunta…",
}: {
  onSend: (text: string) => void;
  onPhoto: (url: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const handleFile = (f?: File) => {
    if (f) onPhoto(URL.createObjectURL(f));
  };

  return (
    <div className="border-t bg-background/90 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:px-8">
      <form
        className="mx-auto flex max-w-3xl items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onSend(text.trim());
          setText("");
        }}
      >
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div className="flex flex-1 items-end gap-1 rounded-2xl border border-input bg-card p-1.5 shadow-soft focus-within:border-primary focus-within:ring-4 focus-within:ring-primary-soft">
          <button
            type="button"
            aria-label="Tomar foto"
            onClick={() => camRef.current?.click()}
            className="rounded-xl p-2 text-muted-foreground hover:bg-secondary hover:text-primary"
          >
            <Camera className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Subir foto"
            onClick={() => fileRef.current?.click()}
            className="hidden rounded-xl p-2 text-muted-foreground hover:bg-secondary hover:text-primary sm:block"
          >
            <ImagePlus className="size-5" />
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={disabled}
            placeholder={placeholder}
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />
        </div>
        <Button
          type="submit"
          size="icon"
          aria-label="Enviar"
          disabled={disabled || !text.trim()}
          className="size-[52px] rounded-2xl"
        >
          <SendHorizontal className="size-5" />
        </Button>
      </form>
    </div>
  );
}
