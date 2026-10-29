import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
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
  const navigate = useNavigate();
  return (
    <AuthLayout
      title="Crea tu cuenta"
      subtitle="Solo te tomará un minuto."
      footer={
        <span className="text-muted-foreground">
          ¿Ya tienes cuenta?{" "}
          <Link to="/" className="font-semibold text-primary hover:underline">
            Inicia sesión
          </Link>
        </span>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ to: "/chats" });
        }}
      >
        <Field label="Nombre">
          <input className={inputClass} placeholder="Camila Rojas" />
        </Field>
        <Field label="Correo electrónico">
          <input type="email" className={inputClass} placeholder="tu@correo.com" />
        </Field>
        <Field label="Contraseña">
          <input type="password" className={inputClass} placeholder="Mínimo 8 caracteres" />
        </Field>
        <label className="flex items-start gap-3 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">
          <input type="checkbox" defaultChecked className="mt-0.5 size-4 accent-primary" />
          <span>
            Entiendo que DermaPrev entrega una orientación preliminar y no un diagnóstico médico.
            Acepto los términos y la política de privacidad.
          </span>
        </label>
        <Button type="submit" variant="hero" size="xl" className="w-full">
          Crear cuenta <ArrowRight />
        </Button>
      </form>
      <Divider label="o regístrate con" />
      <SocialButtons />
    </AuthLayout>
  );
}
