import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AuthLayout,
  Divider,
  Field,
  SocialButtons,
  inputClass,
} from "@/components/dermaprev/AuthLayout";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Iniciar sesión · DermaPrev" },
      {
        name: "description",
        content: "Accede a DermaPrev y revisa tus consultas de lunares y lesiones de piel.",
      },
      { property: "og:title", content: "Iniciar sesión · DermaPrev" },
      {
        property: "og:description",
        content: "Orientación preliminar sobre lesiones de piel a partir de una foto.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [show, setShow] = useState(false);

  return (
    <AuthLayout
      title="Hola de nuevo"
      subtitle="Inicia sesión para continuar con tus consultas."
      footer={
        <span className="text-muted-foreground">
          ¿Aún no tienes cuenta?{" "}
          <Link to="/registro" className="font-semibold text-primary hover:underline">
            Crear cuenta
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
        <Field label="Correo electrónico">
          <input
            type="email"
            defaultValue="camila.rojas@correo.cl"
            className={inputClass}
            placeholder="tu@correo.com"
          />
        </Field>
        <Field
          label="Contraseña"
          aside={
            <Link to="/recuperar" className="text-xs font-medium text-primary hover:underline">
              ¿La olvidaste?
            </Link>
          }
        >
          <div className="relative">
            <input
              type={show ? "text" : "password"}
              defaultValue="contraseña"
              className={inputClass + " pr-12"}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <Button type="submit" variant="hero" size="xl" className="w-full">
          Iniciar sesión <ArrowRight />
        </Button>
      </form>
      <Divider label="o continúa con" />
      <SocialButtons />
      <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
        DermaPrev ofrece orientación preliminar y no reemplaza la evaluación de un dermatólogo.
      </p>
    </AuthLayout>
  );
}
