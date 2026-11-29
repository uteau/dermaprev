import { createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import { RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentType, ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthLayout } from "@/components/dermaprev/AuthLayout";
import { renderErrorPage } from "@/lib/error-page";
import { Route as Root } from "@/routes/__root";

function renderInRouter(component: () => ReactElement) {
  const router = createRouter({
    routeTree: createRootRoute({ component }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Textos visibles", () => {
  it("la portada de acceso no promete preguntas, que ya no existen", async () => {
    renderInRouter(() => (
      <AuthLayout title="Título" subtitle="Subtítulo">
        <div />
      </AuthLayout>
    ));

    expect(
      await screen.findByText("Una foto. Una orientación. Más tranquilidad."),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/preguntas/i);
  });

  it("la página 404 está en español", async () => {
    renderInRouter(Root.options.notFoundComponent as () => ReactElement);

    expect(await screen.findByText("Página no encontrada")).toBeInTheDocument();
    expect(screen.getByText("La página que buscas no existe o cambió de dirección.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  });

  it("la página de error está en español", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ErrorComponent = Root.options.errorComponent as ComponentType<{
      error: Error;
      reset: () => void;
    }>;
    renderInRouter(() => <ErrorComponent error={new Error("x")} reset={() => {}} />);

    expect(await screen.findByText("No pudimos cargar la página")).toBeInTheDocument();
    expect(screen.getByText("Algo salió mal. Puedes reintentar o volver al inicio.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
  });

  it("la página de error del servidor está en español", () => {
    const page = new DOMParser().parseFromString(renderErrorPage(), "text/html");

    expect(page.documentElement.lang).toBe("es");
    expect(page.title).toBe("No pudimos cargar la página");
    expect(page.body.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "No pudimos cargar la página Algo salió mal. Puedes reintentar o volver al inicio. Reintentar Volver al inicio",
    );
  });
});
