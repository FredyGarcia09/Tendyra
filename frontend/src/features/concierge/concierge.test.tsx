import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { ConciergeChat } from "./ConciergeChat";
import { useConciergeStore } from "./conciergeStore";
import ConciergePage from "./index";

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value,
  });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Concierge IA", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setOnline(true);
    useConciergeStore.setState({ sessions: {} });
  });

  it("renderiza respuestas de IA y mensajes de usuario estrictamente como texto plano sin HTML", async () => {
    const user = userEvent.setup();
    const xssPayload = '<script>window.__xss=true</script><img src="x" onerror="alert(1)" /><b>hola</b>';

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          conversation_id: "conv-1",
          reply: xssPayload,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const { container } = renderWithQuery(<ConciergePage />);

    const input = screen.getByPlaceholderText("Escribe tu consulta…");
    await user.type(input, "<img src=x onerror=alert(1)> ¿hay café?");
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }));

    await waitFor(() => {
      expect(screen.getByText(xssPayload)).toBeInTheDocument();
    });

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/v1/ai/chat",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
  });

  it("conserva conversation_id entre turnos en modo público", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ conversation_id: "conv-pub-99", reply: "Tenemos espresso." }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ conversation_id: "conv-pub-99", reply: "Cuesta $45.00 MXN." }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    renderWithQuery(<ConciergeChat scope={{ kind: "public", slug: "cafe-norte", storeName: "Café Norte" }} />);

    const input = screen.getByPlaceholderText("Escribe tu consulta…");
    await user.type(input, "¿Qué café tienen?");
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }));

    await waitFor(() => {
      expect(screen.getByText("Tenemos espresso.")).toBeInTheDocument();
    });

    await user.type(input, "¿Cuánto cuesta?");
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }));

    await waitFor(() => {
      expect(screen.getByText("Cuesta $45.00 MXN.")).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      "/api/v1/public/stores/cafe-norte/ai/chat",
      expect.objectContaining({
        body: JSON.stringify({ message: "¿Qué café tienen?" }),
      }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      "/api/v1/public/stores/cafe-norte/ai/chat",
      expect.objectContaining({
        body: JSON.stringify({ message: "¿Cuánto cuesta?", conversation_id: "conv-pub-99" }),
      }),
    );
  });

  it("muestra estado de carga y maneja límite de consultas 429", async () => {
    const user = userEvent.setup();
    let resolveFetch: ((res: Response) => void) | undefined;
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    renderWithQuery(<ConciergeChat scope={{ kind: "staff" }} />);

    const input = screen.getByPlaceholderText("Escribe tu consulta…");
    await user.type(input, "Dame resumen");
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }));

    expect(screen.getByText("Consultando catálogo…")).toBeInTheDocument();

    resolveFetch?.(
      new Response(
        JSON.stringify({ type: "about:blank", title: "Too Many Requests", status: 429 }),
        { status: 429, headers: { "Content-Type": "application/problem+json" } },
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Límite de consultas (429)");
    });
    expect(ApiError).toBeDefined();
  });

  it("muestra estado sin conexión y bloquea envíos offline", () => {
    setOnline(false);

    renderWithQuery(<ConciergeChat scope={{ kind: "public", slug: "mi-tienda" }} />);

    expect(screen.getByText(/Concierge requiere conexión a internet/i)).toBeInTheDocument();
    expect(screen.getByText("Sin conexión")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Requiere conexión a internet")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Enviar mensaje" })).toBeDisabled();
  });
});
