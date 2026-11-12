import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useAuthUser() {
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState<string>("");
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!active || !data.user) return;
      setUser(data.user);
      const { data: p } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", data.user.id)
        .maybeSingle();
      if (active) setName(p?.display_name || data.user.email?.split("@")[0] || "");
    });
    return () => {
      active = false;
    };
  }, []);
  return { user, name };
}

export function authErrorMessage(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Correo o contraseña incorrectos.";
  if (m.includes("email not confirmed")) return "Confirma tu correo antes de iniciar sesión.";
  if (m.includes("already registered")) return "Ya existe una cuenta con ese correo.";
  if (m.includes("password")) return "La contraseña debe tener al menos 8 caracteres y no ser común.";
  return "Algo salió mal. Inténtalo de nuevo.";
}
