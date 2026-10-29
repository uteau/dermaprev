import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthLayout, Field, inputClass } from "@/components/dermaprev/AuthLayout";

export const Route = createFileRoute("/recuperar")({
  head: () => ({
    meta: [
      { title: "Recuperar contraseña · DermaPrev" },
      { name: "description", content: "Restablece la contraseña de tu cuenta DermaPrev." },
      { property: "og:title", content: "Recuperar contraseña · DermaPrev" },
      { property: "og:description", content: "Te enviaremos un enlace para crear una nueva contraseña." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RecoverPage,
});

function RecoverPage() {
  const [sent, setSent] = useState(false);
  return (
    <AuthLayout
      title={sent ? "Revisa tu correo" : "Recupera tu acceso"}
      subtitle={
        sent
          ? "Te enviamos un enlace para crear una nueva contraseña."
          : "Escribe tu correo y te enviaremos un enlace."
      }
      footer={
        <Link to="/" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
          <ArrowLeft className="size-4" /> Volver a iniciar sesión
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col items-center rounded-2xl border bg-card p-8 text-center shadow-soft">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <MailCheck className="size-6" />
          </span>
          <p className="mt-4 text-sm text-muted-foreground">
            Enviado a <span className="font-semibold text-foreground">camila.rojas@correo.cl</span>.
            El enlace vence en 30 minutos.
          </p>
          <Button variant="outline" className="mt-6" onClick={() => setSent(false)}>
            Reenviar correo
          </Button>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
        >
          <Field label="Correo electrónico">
            <input type="email" className={inputClass} placeholder="tu@correo.com" />
          </Field>
          <Button type="submit" variant="hero" size="xl" className="w-full">
            Enviar enlace
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
