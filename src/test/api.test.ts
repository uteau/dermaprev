import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";

const reply = (status: number, body?: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
afterEach(() => vi.unstubAllGlobals());

it("me devuelve null con 401", async () => {
  reply(401, { detail: "x" });
  expect(await api.me()).toBeNull();
});
it("usa el detail como mensaje", async () => {
  reply(429, { detail: "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo." });
  await expect(api.login("a@b.cl", "x")).rejects.toMatchObject({
    status: 429,
    message: "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.",
  });
});
it("avisa si no hay conexión", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
  await expect(api.listAnalyses()).rejects.toMatchObject({
    status: 0,
    message: "No pudimos conectar con el servidor.",
  });
});
it("tolera errores que no son JSON", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("<html>", { status: 502 })),
  );
  await expect(api.listAnalyses()).rejects.toMatchObject({
    status: 502,
    message: "Algo salió mal. Inténtalo de nuevo.",
  });
});
it("sube la foto en multipart", async () => {
  reply(201, { id: "1" });
  await api.createAnalysis(new Blob(["x"], { type: "image/jpeg" }));
  expect((vi.mocked(fetch).mock.calls[0]![1]!.body as FormData).get("image")).toBeInstanceOf(Blob);
});
