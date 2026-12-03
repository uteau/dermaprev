import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, ApiError, type Analysis, type Level } from "@/lib/api";
import { NewAnalysis } from "@/routes/chats.nuevo";

vi.mock("@/lib/api", async (orig) => {
  const mod = await orig<typeof import("@/lib/api")>();
  return {
    ...mod,
    api: { ...mod.api, createAnalysis: vi.fn(), reportWarning: vi.fn(async () => undefined) },
  };
});
vi.mock("@/lib/image", () => ({ prepareImage: vi.fn(async (f: File) => f) }));

function analysis(level: Level, kind: Analysis["model"]["kind"] = "demo"): Analysis {
  const top =
    level === "alto"
      ? { label: "mel", name: "Melanoma", confidence: 0.58 }
      : { label: "nv", name: "Lunar (nevus)", confidence: level === "bajo" ? 0.84 : 0.46 };
  return {
    id: `a-${level}`,
    createdAt: "2026-11-29T12:00:00Z",
    level,
    top,
    probabilities: [{ label: top.label, name: top.name, probability: top.confidence }],
    uncertainty: null,
    recommendation: { text: `Mensaje ${level}.`, source: "predefinida" },
    model: { name: kind, kind },
    warning: { shownAt: null, confirmedAt: null },
  };
}

function setup() {
  const root = createRootRoute({ component: Outlet });
  const nuevo = createRoute({
    getParentRoute: () => root,
    path: "/chats/nuevo",
    component: NewAnalysis,
  });
  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <p>Inicio</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([home, nuevo]),
    history: createMemoryHistory({ initialEntries: ["/chats/nuevo"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const photo = new File(["foto"], "lunar.jpg", { type: "image/jpeg" });

async function choosePhoto() {
  const input = (await screen.findByLabelText("Elegir foto de la galería")) as HTMLInputElement;
  fireEvent.change(input, { target: { files: [photo] } });
  return screen.findByRole("button", { name: "Usar foto" });
}

// Dos clics antes de que React vuelva a pintar, como un doble clic real.
const doubleClick = (el: HTMLElement) =>
  act(() => {
    el.click();
    el.click();
  });

const create = () => vi.mocked(api.createAnalysis);

beforeEach(() => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }),
  );
});
afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

it("dos clics en Usar foto crean un solo análisis", async () => {
  create().mockResolvedValue(analysis("bajo"));
  setup();
  const use = await choosePhoto();
  doubleClick(use);
  expect(await screen.findByRole("heading", { name: "Lunar (nevus)" })).toBeInTheDocument();
  expect(create()).toHaveBeenCalledTimes(1);
  expect(create().mock.calls[0]![0]).toBe(photo);
});

it("nivel alto: aviso rojo y resultado tras Entendido", async () => {
  create().mockResolvedValue(analysis("alto"));
  setup();
  fireEvent.click(await choosePhoto());
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("600 360 7777");
  expect(alert).toHaveAttribute("data-level", "alto");
  expect(screen.queryByRole("heading", { name: "Melanoma" })).not.toBeInTheDocument();
  await waitFor(() => expect(api.reportWarning).toHaveBeenCalledWith("a-alto", "shown"));
  fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
  expect(await screen.findByRole("heading", { name: "Melanoma" })).toBeInTheDocument();
  expect(vi.mocked(api.reportWarning).mock.calls).toEqual([
    ["a-alto", "shown"],
    ["a-alto", "confirmed"],
  ]);
});

it("nivel medio: aviso amarillo sobre el resultado, sin Entendido", async () => {
  create().mockResolvedValue(analysis("medio"));
  setup();
  fireEvent.click(await choosePhoto());
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveAttribute("data-level", "medio");
  expect(alert).toHaveTextContent("600 360 7777");
  expect(screen.getByRole("heading", { name: "Lunar (nevus)" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Entendido" })).not.toBeInTheDocument();
  await waitFor(() => expect(api.reportWarning).toHaveBeenCalledWith("a-medio", "shown"));
});

it("nivel bajo: sin aviso", async () => {
  create().mockResolvedValue(analysis("bajo"));
  setup();
  fireEvent.click(await choosePhoto());
  expect(await screen.findByRole("heading", { name: "Lunar (nevus)" })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(api.reportWarning).not.toHaveBeenCalled();
});

it.each([
  ["demo", "Clasificador de prueba: resultado simulado"],
  ["provisional", "Modelo público provisional, no entrenado por el equipo"],
] as const)("marca del clasificador %s", async (kind, text) => {
  create().mockResolvedValue(analysis("bajo", kind));
  setup();
  fireEvent.click(await choosePhoto());
  expect(await screen.findByText(text)).toBeInTheDocument();
});

it("marca del modelo del equipo incluye el nombre", async () => {
  create().mockResolvedValue({
    ...analysis("bajo", "team"),
    model: { name: "ham10000-efficientnet-b0-v1", kind: "team" },
  });
  setup();
  fireEvent.click(await choosePhoto());
  expect(
    await screen.findByText("Modelo DermaPrev ham10000-efficientnet-b0-v1"),
  ).toBeInTheDocument();
});

it("503 muestra Reintentar y dos clics hacen una sola llamada más", async () => {
  create()
    .mockRejectedValueOnce(new ApiError(503, "No pudimos analizar la foto. Inténtalo de nuevo."))
    .mockResolvedValue(analysis("bajo"));
  setup();
  fireEvent.click(await choosePhoto());
  expect(
    await screen.findByText("No pudimos analizar la foto. Inténtalo de nuevo."),
  ).toBeInTheDocument();
  const retry = screen.getByRole("button", { name: "Reintentar" });
  doubleClick(retry);
  expect(await screen.findByRole("heading", { name: "Lunar (nevus)" })).toBeInTheDocument();
  expect(create()).toHaveBeenCalledTimes(2);
  expect(create().mock.calls[1]![0]).toBe(create().mock.calls[0]![0]);
});

it("a los 20 s sin respuesta avisa y aborta", async () => {
  create().mockImplementation(() => new Promise(() => {}));
  setup();
  const use = await choosePhoto();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  fireEvent.click(use);
  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(screen.getByText("El análisis tardó demasiado. Inténtalo de nuevo.")).toBeInTheDocument();
  expect(create().mock.calls[0]![1]!.aborted).toBe(true);
  expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
});

it("401 pide iniciar sesión sin Reintentar", async () => {
  create().mockRejectedValue(new ApiError(401, "No has iniciado sesión."));
  setup();
  fireEvent.click(await choosePhoto());
  expect(await screen.findByText("Tu sesión caducó. Inicia sesión de nuevo.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /iniciar sesión/i })).toHaveAttribute("href", "/");
  expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
});
