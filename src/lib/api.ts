// Cliente de la API local de DermaPrev (FastAPI detrás del proxy /api de Vite).

export type User = { id: string; name: string; email: string; birthDate: string | null };
export type Level = "bajo" | "medio" | "alto";
export type Analysis = {
  id: string;
  createdAt: string;
  level: Level;
  top: { label: string; name: string; confidence: number };
  probabilities: { label: string; name: string; probability: number }[];
  uncertainty: number | null;
  recommendation: { text: string; source: "predefinida" | "llm" };
  model: { name: string; kind: "demo" | "provisional" | "team" };
  warning: { shownAt: string | null; confirmedAt: string | null };
};
export type RegisterData = {
  name: string;
  email: string;
  password: string;
  passwordConfirm: string;
  isAdult: boolean;
  consent: boolean;
};
export type ProfilePatch = { name?: string; birthDate?: string | null };

const OFFLINE = "No pudimos conectar con el servidor.";
const GENERIC = "Algo salió mal. Inténtalo de nuevo.";

/** Error de la API. `status` es 0 cuando no hubo respuesta del servidor. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { credentials: "same-origin", ...init });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, OFFLINE);
  }
  if (!res.ok) {
    let message = GENERIC;
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body?.detail === "string" && body.detail) message = body.detail;
    } catch {
      // cuerpo no JSON (p. ej. página del proxy): se usa el mensaje genérico
    }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  async me(): Promise<User | null> {
    try {
      return await request<User>("/profile");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
  login: (email: string, password: string) =>
    request<User>("/auth/login", json("POST", { email, password })),
  register: (data: RegisterData) => request<User>("/auth/register", json("POST", data)),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  updateProfile: (patch: ProfilePatch) => request<User>("/profile", json("PATCH", patch)),
  deleteAccount: () => request<void>("/profile", { method: "DELETE" }),
  createAnalysis(image: Blob, signal?: AbortSignal) {
    const body = new FormData();
    body.append("image", image, image instanceof File ? image.name : "foto");
    return request<Analysis>("/analyses", { method: "POST", body, signal: signal ?? null });
  },
  listAnalyses: () => request<Analysis[]>("/analyses"),
  getAnalysis: (id: string) => request<Analysis>(`/analyses/${encodeURIComponent(id)}`),
  reportWarning: (id: string, action: "shown" | "confirmed") =>
    request<void>(`/analyses/${encodeURIComponent(id)}/warning`, json("POST", { action })),
};
