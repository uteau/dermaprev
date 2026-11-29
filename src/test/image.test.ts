import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { prepareImage } from "@/lib/image";

const MB = 1024 * 1024;
let canvases: { width: number; height: number; type?: string }[] = [];

function fakeFile(name: string, type: string, size: number, width: number, height: number) {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  dims.set(file, { width, height });
  return file;
}
const dims = new WeakMap<Blob, { width: number; height: number }>();

beforeEach(() => {
  canvases = [];
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async (blob: Blob) => {
      const d = dims.get(blob);
      if (!d) throw new DOMException("no se puede decodificar", "InvalidStateError");
      return { ...d, close: vi.fn() };
    }),
  );
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
      }
      async convertToBlob(opts: { type: string }) {
        canvases.push({ width: this.width, height: this.height, type: opts.type });
        const out = new Blob(["y"], { type: opts.type });
        dims.set(out, { width: this.width, height: this.height });
        return out;
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

it("devuelve sin cambios un PNG de 600 × 600 y 1 MB", async () => {
  const file = fakeFile("a.png", "image/png", 1 * MB, 600, 600);
  expect(await prepareImage(file)).toBe(file);
  expect(canvases).toHaveLength(0);
});

it("reduce un JPEG de 4000 × 3000 y 6 MB a 2048 × 1536", async () => {
  const out = await prepareImage(fakeFile("b.jpg", "image/jpeg", 6 * MB, 4000, 3000));
  expect(out.type).toBe("image/jpeg");
  expect(canvases.at(-1)).toMatchObject({ width: 2048, height: 1536, type: "image/jpeg" });
});

it("rechaza un JPEG de 500 × 900", async () => {
  await expect(prepareImage(fakeFile("c.jpg", "image/jpeg", MB, 500, 900))).rejects.toThrow(
    "La foto debe medir al menos 512 × 512 píxeles. Acércate un poco más.",
  );
});

it("rechaza un PDF", async () => {
  await expect(prepareImage(fakeFile("d.pdf", "application/pdf", MB, 600, 600))).rejects.toThrow(
    "Usa una foto JPG o PNG.",
  );
});

it("avisa si no puede leer la imagen", async () => {
  const file = new File(["roto"], "e.jpg", { type: "image/jpeg" });
  await expect(prepareImage(file)).rejects.toThrow(
    "No pudimos leer la imagen. Prueba con otra foto.",
  );
});
