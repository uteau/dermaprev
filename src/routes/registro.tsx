import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { meQuery } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { AuthLayout, Field, inputClass } from "@/components/dermaprev/AuthLayout";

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

export function RegisterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [isAdult, setIsAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const sending = useRef(false);

  const validate = () => {
    if (!isAdult) return "DermaPrev es solo para personas mayores de 18 años.";
    if (!consent) return "Debes aceptar el consentimiento informado.";
    if (password.length < 8 || !/\p{L}/u.test(password) || !/\d/.test(password))
      return "La contraseña debe tener al menos 8 caracteres, con letras y números.";
    if (password !== passwordConfirm) return "Las contraseñas no coinciden.";
    return "";
  };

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
        onSubmit={async (e) => {
          e.preventDefault();
          if (sending.current) return;
          const problem = validate();
          setError(problem);
          if (problem) return;
          sending.current = true;
          setLoading(true);
          try {
            const me = await api.register({
              name,
              email,
              password,
              passwordConfirm,
              isAdult,
              consent,
            });
            queryClient.setQueryData(meQuery.queryKey, me);
            await navigate({ to: "/chats" });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Algo salió mal. Inténtalo de nuevo.");
          } finally {
            sending.current = false;
            setLoading(false);
          }
        }}
      >
        <Field label="Nombre">
          <input
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder="Camila Rojas"
          />
        </Field>
        <Field label="Correo electrónico">
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="tu@correo.com"
          />
        </Field>
        <Field label="Contraseña">
          <input
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            placeholder="8 caracteres o más, con letras y números"
          />
        </Field>
        <Field label="Confirmar contraseña">
          <input
            type="password"
            required
            autoComplete="new-password"
            value={passwordConfirm}
            onChange={(e) => setPasswordConfirm(e.target.value)}
            className={inputClass}
          />
        </Field>
        <label className="flex items-start gap-3 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">
          <input
            type="checkbox"
            checked={isAdult}
            onChange={(e) => setIsAdult(e.target.checked)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>Declaro ser mayor de 18 años</span>
        </label>
        <label className="flex items-start gap-3 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            Doy mi consentimiento informado: entiendo que DermaPrev entrega una orientación
            preliminar y no un diagnóstico médico, que mi foto se analiza y no se guarda, y que se
            guardan los resultados de mis análisis hasta que borre mi cuenta.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" variant="hero" size="xl" className="w-full" disabled={loading}>
          {loading ? "Creando…" : "Crear cuenta"} <ArrowRight />
        </Button>
      </form>
    </AuthLayout>
  );
}
