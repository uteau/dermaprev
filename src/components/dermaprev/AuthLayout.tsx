import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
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
            Una foto. Una orientación. Más tranquilidad.
          </p>
          <p className="mt-4 flex items-center gap-2 text-sm text-overlay-foreground/80">
            <ShieldCheck className="size-4" />
            Tu foto se analiza y no se guarda.
          </p>
        </div>
      </div>

      <div className="relative -mt-6 flex min-h-[calc(100dvh-14rem+1.5rem)] flex-col rounded-t-3xl bg-background px-6 pb-8 pt-8 md:mt-0 md:min-h-dvh md:rounded-none md:px-12 md:py-12 lg:px-20">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
          <h1 className="font-display text-4xl leading-tight tracking-tight md:text-5xl">
            {title}
          </h1>
          <p className="mt-2 text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
        {footer && <div className="mx-auto mt-8 w-full max-w-sm text-center text-sm">{footer}</div>}
      </div>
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
