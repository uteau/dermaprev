import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError, type User } from "@/lib/api";
import { meQuery, useAuthUser } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Field, inputClass } from "@/components/dermaprev/AuthLayout";
import { Logo } from "@/components/dermaprev/Logo";

export const Route = createFileRoute("/perfil")({
  ssr: false,
  head: () => ({ meta: [{ title: "Mi perfil · DermaPrev" }] }),
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.fetchQuery(meQuery);
    if (!user) throw redirect({ to: "/" });
  },
  component: ProfilePage,
});

const CONFIRM_WORD = "ELIMINAR";

function ProfilePage() {
  const { user } = useAuthUser();
  if (!user) return null;
  return <ProfileForm user={user} key={user.id} />;
}

function ProfileForm({ user }: { user: User }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState(user.name);
  const [birthDate, setBirthDate] = useState(user.birthDate ?? "");
  const [error, setError] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const leave = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    navigate({ to: "/", replace: true });
  };

  // Sesión caducada mientras se editaba: volver al inicio de sesión.
  const handleAuthError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      toast.error("Tu sesión caducó. Inicia sesión de nuevo.");
      void leave();
      return true;
    }
    return false;
  };

  const save = useMutation({
    mutationFn: () => api.updateProfile({ name, birthDate: birthDate || null }),
    onSuccess: (me) => {
      queryClient.setQueryData(meQuery.queryKey, me);
      setName(me.name);
      setError("");
      toast.success("Perfil guardado.");
    },
    onError: (err) => {
      if (!handleAuthError(err)) setError(err.message);
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteAccount(),
    onSuccess: async () => {
      toast.success("Tu cuenta y tus análisis se eliminaron.");
      await leave();
    },
    onError: (err) => {
      if (!handleAuthError(err)) setDeleteError(err.message);
    },
  });

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // sin conexión: igual se olvida la sesión en el navegador
    }
    await leave();
  };

  return (
    <div className="min-h-dvh bg-background">
      <header className="flex items-center justify-between border-b px-5 py-4 md:px-8">
        <Link
          to="/chats"
          className="flex items-center gap-2 rounded-xl p-1.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Mis análisis
        </Link>
        <Logo />
      </header>

      <main className="mx-auto w-full max-w-md px-6 py-8">
        <h1 className="font-display text-4xl leading-tight tracking-tight">Mi perfil</h1>
        <p className="mt-2 text-muted-foreground">Revisa y actualiza tus datos.</p>

        <form
          className="mt-8 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!save.isPending) save.mutate();
          }}
        >
          <Field label="Nombre">
            <input
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Fecha de nacimiento">
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div>
            <span className="mb-1.5 block text-sm font-medium">Correo electrónico</span>
            <p className="flex h-12 items-center rounded-xl border border-input bg-secondary px-4 text-base text-muted-foreground">
              {user.email}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">El correo no se puede cambiar.</p>
          </div>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            variant="hero"
            size="xl"
            className="w-full"
            disabled={save.isPending}
          >
            {save.isPending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </form>

        <Button variant="outline" size="lg" className="mt-4 w-full" onClick={logout}>
          <LogOut /> Cerrar sesión
        </Button>

        <section className="mt-10 rounded-2xl border border-destructive/30 p-5">
          <h2 className="font-semibold">Eliminar mi cuenta</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Se borran tu cuenta y todos tus análisis de inmediato. No se puede deshacer.
          </p>
          <AlertDialog
            onOpenChange={(open) => {
              if (!open) {
                setConfirmText("");
                setDeleteError("");
              }
            }}
          >
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="mt-4">
                <Trash2 /> Eliminar mi cuenta
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar tu cuenta?</AlertDialogTitle>
                <AlertDialogDescription>
                  Se borrarán tu cuenta y todos tus análisis. Escribe {CONFIRM_WORD} para confirmar.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <input
                aria-label={`Escribe ${CONFIRM_WORD} para confirmar`}
                autoComplete="off"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className={inputClass}
                placeholder={CONFIRM_WORD}
              />
              {deleteError && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {deleteError}
                </p>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <Button
                  variant="destructive"
                  disabled={confirmText !== CONFIRM_WORD || remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  {remove.isPending ? "Eliminando…" : "Eliminar definitivamente"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </main>
    </div>
  );
}
