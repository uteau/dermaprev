import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable/index";
import heroImg from "@/assets/login-hero.jpg";
import { Logo } from "./Logo";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[1.05fr_1fr] lg:grid-cols-[1.2fr_1fr]">
      {/* Imagen: banda superior en móvil, panel izquierdo en web */}
      <div className="relative h-56 overflow-hidden md:sticky md:top-0 md:h-dvh">
        <img
          src={heroImg}
          alt="Piel con lunares a la luz natural"
          width={1024}
          height={1280}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-overlay via-overlay/20 to-transparent" />
        <div className="absolute left-5 top-5 md:left-10 md:top-10">
          <Logo light />
        </div>
        <div className="absolute bottom-10 left-10 right-10 hidden max-w-md md:block">
          <p className="font-display text-5xl leading-[1.05] text-overlay-foreground lg:text-6xl">
            Una foto. Unas preguntas. Más tranquilidad.
          </p>
          <p className="mt-4 flex items-center gap-2 text-sm text-overlay-foreground/80">
            <ShieldCheck className="size-4" />
            Tus imágenes se cifran y nunca se comparten sin tu permiso.
          </p>
        </div>
      </div>

      <div className="relative -mt-6 flex min-h-[calc(100dvh-14rem+1.5rem)] flex-col rounded-t-3xl bg-background px-6 pb-8 pt-8 md:mt-0 md:min-h-dvh md:rounded-none md:px-12 md:py-12 lg:px-20">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
          <h1 className="font-display text-4xl leading-tight tracking-tight md:text-5xl">{title}</h1>
          <p className="mt-2 text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
        {footer && <div className="mx-auto mt-8 w-full max-w-sm text-center text-sm">{footer}</div>}
      </div>
    </div>
  );
}

export function SocialButtons() {
  const go = async (provider: "google" | "apple") => {
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result.error) toast.error("No pudimos conectar con tu cuenta. Inténtalo de nuevo.");
    else if (!result.redirected) window.location.assign("/chats");
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={() => go("google")}
        className="flex h-11 items-center justify-center gap-2 rounded-xl border border-input bg-card text-sm font-medium transition-colors hover:bg-secondary"
      >
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
          <path fill="currentColor" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" opacity=".9" />
          <path fill="currentColor" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" opacity=".7" />
          <path fill="currentColor" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" opacity=".5" />
          <path fill="currentColor" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6Z" opacity=".8" />
        </svg>
        Google
      </button>
      <button
        type="button"
        onClick={() => go("apple")}
        className="flex h-11 items-center justify-center gap-2 rounded-xl border border-input bg-card text-sm font-medium transition-colors hover:bg-secondary"
      >
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
          <path
            fill="currentColor"
            d="M16.4 12.6c0-2.5 2-3.6 2.1-3.7a4.6 4.6 0 0 0-3.6-2c-1.5-.2-3 .9-3.7.9-.8 0-2-.9-3.2-.8a4.8 4.8 0 0 0-4 2.4c-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.3 1.3-2.6 1.3-2.7 0 0-2.4-1-2.3-3.9ZM14 5.3c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4Z"
          />
        </svg>
        Apple
      </button>
    </div>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function Field({
  label,
  children,
  aside,
}: {
  label: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-sm font-medium">
        {label}
        {aside}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "h-12 w-full rounded-xl border border-input bg-card px-4 text-base outline-none transition-shadow placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary-soft";
