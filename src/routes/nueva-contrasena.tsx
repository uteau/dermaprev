import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout, Field, inputClass } from "@/components/dermaprev/AuthLayout";
import { authErrorMessage } from "@/hooks/use-auth";

export const Route = createFileRoute("/nueva-contrasena")({
  head: () => ({
    meta: [
      { title: "Nueva contraseña · DermaPrev" },
      { name: "description", content: "Crea una nueva contraseña para tu cuenta DermaPrev." },
      { property: "og:title", content: "Nueva contraseña · DermaPrev" },
      { property: "og:description", content: "Crea una nueva contraseña para tu cuenta DermaPrev." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewPasswordPage,
});

function NewPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <AuthLayout title="Nueva contraseña" subtitle="Elige una contraseña de al menos 8 caracteres.">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
          setLoading(true);
          const { error } = await supabase.auth.updateUser({ password });
          setLoading(false);
          if (error) return setError(authErrorMessage(error.message));
          navigate({ to: "/chats" });
        }}
      >
        <Field label="Contraseña nueva">
          <input
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </Field>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        <Button type="submit" variant="hero" size="xl" className="w-full" disabled={loading}>
          Guardar contraseña <ArrowRight />
        </Button>
      </form>
    </AuthLayout>
  );
}
