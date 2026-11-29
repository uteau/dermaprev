import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { RegisterPage } from "@/routes/registro";

vi.mock("@/lib/api", async (orig) => {
  const mod = await orig<typeof import("@/lib/api")>();
  return { ...mod, api: { ...mod.api, register: vi.fn(), me: vi.fn(async () => null) } };
});

function setup() {
  const root = createRootRoute({ component: Outlet });
  const registro = createRoute({
    getParentRoute: () => root,
    path: "/registro",
    component: RegisterPage,
  });
  const chats = createRoute({
    getParentRoute: () => root,
    path: "/chats",
    component: () => <p>Página de chats</p>,
  });
  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <p>Inicio</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([home, registro, chats]),
    history: createMemoryHistory({ initialEntries: ["/registro"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

async function fill(overrides: { confirm?: string } = {}) {
  fireEvent.change(await screen.findByLabelText("Nombre"), { target: { value: "Ana Paz" } });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: "ana@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "segura123" } });
  fireEvent.change(screen.getByLabelText("Confirmar contraseña"), {
    target: { value: overrides.confirm ?? "segura123" },
  });
}
const check = (name: RegExp) => fireEvent.click(screen.getByRole("checkbox", { name }));
const submit = () => fireEvent.click(screen.getByRole("button", { name: /crear cuenta/i }));

beforeEach(() => vi.mocked(api.register).mockReset());
afterEach(() => vi.clearAllMocks());

it("no envía nada sin consentimiento ni mayoría de edad", async () => {
  setup();
  await fill();
  submit();
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  check(/mayor de 18/i);
  submit();
  expect(await screen.findByText("Debes aceptar el consentimiento informado.")).toBeInTheDocument();
  expect(api.register).not.toHaveBeenCalled();
});

it("avisa si las contraseñas no coinciden", async () => {
  setup();
  await fill({ confirm: "otra1234" });
  check(/mayor de 18/i);
  check(/consentimiento/i);
  submit();
  expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
  expect(api.register).not.toHaveBeenCalled();
});

it("registra una vez y navega a /chats", async () => {
  vi.mocked(api.register).mockResolvedValue({
    id: "1",
    name: "Ana Paz",
    email: "ana@example.com",
    birthDate: null,
  });
  const router = setup();
  await fill();
  check(/mayor de 18/i);
  check(/consentimiento/i);
  submit();
  expect(await screen.findByText("Página de chats")).toBeInTheDocument();
  expect(api.register).toHaveBeenCalledTimes(1);
  expect(api.register).toHaveBeenCalledWith({
    name: "Ana Paz",
    email: "ana@example.com",
    password: "segura123",
    passwordConfirm: "segura123",
    isAdult: true,
    consent: true,
  });
  expect(router.state.location.pathname).toBe("/chats");
});
