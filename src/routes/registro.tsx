import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { authErrorMessage } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  AuthLayout,
  Divider,
  Field,
  SocialButtons,
  inputClass,
} from "@/components/dermaprev/AuthLayout";

export const Route = createFileRoute("/registro")({
  head: () => ({
    meta: [
      { title: "Crear cuenta · DermaPrev" },
      {
        name: "description",
        content: "Crea tu cuenta en DermaPrev para analizar y dar seguimiento a tus lunares.",
      },
      { property: "og:title", content: "Crear cuenta · DermaPrev" },
      {
        property: "og:description",
        content: "Empieza a hacer seguimiento de tu piel con una foto.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegisterPage,
});

function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <AuthLayout
      title={sent ? "Revisa tu correo" : "Crea tu cuenta"}
      subtitle={sent ? "Te enviamos un enlace para confirmar tu cuenta." : "Solo te tomará un minuto."}
      footer={
        <span className="text-muted-foreground">
          ¿Ya tienes cuenta?{" "}
          <Link to="/" className="font-semibold text-primary hover:underline">
            Inicia sesión
          </Link>
        </span>
      }
    >
      {sent ? (
        <div className="flex flex-col items-center rounded-2xl border bg-card p-8 text-center shadow-soft">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <MailCheck className="size-6" />
          </span>
          <p className="mt-4 text-sm text-muted-foreground">
            Enviado a <span className="font-semibold text-foreground">{email}</span>. Abre el enlace
            y luego inicia sesión.
          </p>
        </div>
      ) : (
      <>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          if (!accepted) return setError("Debes aceptar los términos para continuar.");
          if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
          setLoading(true);
          const { error } = await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
          });
          setLoading(false);
          if (error) return setError(authErrorMessage(error.message));
          setSent(true);
        }}
      >
        <Field label="Nombre">
          <input required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Camila Rojas" />
        </Field>
        <Field label="Correo electrónico">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="tu@correo.com" />
        </Field>
        <Field label="Contraseña">
          <input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} placeholder="Mínimo 8 caracteres" />
        </Field>
        <label className="flex items-start gap-3 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
          <span>
            Entiendo que DermaPrev entrega una orientación preliminar y no un diagnóstico médico.
            Acepto los términos y la política de privacidad.
          </span>
        </label>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        <Button type="submit" variant="hero" size="xl" className="w-full" disabled={loading}>
          {loading ? "Creando…" : "Crear cuenta"} <ArrowRight />
        </Button>
      </form>
      <Divider label="o regístrate con" />
      <SocialButtons />
      </>
      )}
    </AuthLayout>
  );
}
