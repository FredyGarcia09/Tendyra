import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { ConciergeChat } from "./ConciergeChat";
import { ConciergeWidget } from "./ConciergeWidget";
import { useConciergeStore } from "./conciergeStore";
import ConciergePage from "./index";

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value,
  });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

function renderWithQuery(ui: React.ReactElement, initialEntry?: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  if (initialEntry) {
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="*" element={ui} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }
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

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/v1/auth/me") {
        return new Response(
          JSON.stringify({
            id: "u-1",
            tenant_id: "t-1",
            email: "owner@tendyra.mx",
            full_name: "Ana",
            role: "owner",
            tenant: { id: "t-1", slug: "cafe-norte", name: "Café Norte", business_type: "food", currency: "MXN" },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/reports/summary") {
        return new Response(
          JSON.stringify({
            orders_count: 8,
            revenue_cents: 124500,
            items_sold: 14,
            counts: { pending: 2, preparing: 1, ready: 1 },
            low_stock_count: 3,
            out_of_stock_count: 1,
            estimated_wait_minutes: 15,
            top_products: [{ name: "Espresso Doble", qty_sold: 6 }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          conversation_id: "conv-1",
          reply: xssPayload,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const { container } = renderWithQuery(<ConciergePage />);

    const input = screen.getByPlaceholderText("Escribe tu consulta…");
    await user.type(input, "<img src=x onerror=alert(1)> ¿hay café?");
    await user.click(screen.getByRole("button", { name: "Enviar mensaje" }));

    await waitFor(() => {
      expect(screen.getByText(xssPayload)).toBeInTheDocument();
      expect(within(screen.getByLabelText("Pulso operativo en vivo")).getByText("$1,245.00")).toBeInTheDocument();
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

  it("ConciergeWidget se abre automáticamente con ?concierge=1, muestra sugerencias de tienda y renderiza texto plano", async () => {
    const user = userEvent.setup();
    const xssReply = "<script>alert('xss')</script>Te recomendamos el Latte de vainilla.";

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ conversation_id: "conv-w1", reply: xssReply }), { status: 200 }),
    );

    const { container } = renderWithQuery(
      <ConciergeWidget slug="cafe-norte" storeName="Café Norte" businessType="food" />,
      "/s/cafe-norte?concierge=1",
    );

    const drawer = await screen.findByRole("dialog", { name: "Concierge · Café Norte" });
    const suggestionBtn = within(drawer).getByRole("button", {
      name: "¿Qué platillos o bebidas recomiendas hoy de Café Norte?",
    });
    await user.click(suggestionBtn);

    await waitFor(() => {
      expect(within(drawer).getByText(xssReply)).toBeInTheDocument();
    });
    expect(container.querySelector("script")).toBeNull();
  });

  it("ConciergePage oculta montos financieros para cashier y muestra pulso en vivo para owner", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/v1/auth/me") {
        return new Response(
          JSON.stringify({
            id: "u-cash",
            tenant_id: "t-1",
            email: "cajero@tendyra.mx",
            full_name: "Luis",
            role: "cashier",
            tenant: { id: "t-1", slug: "cafe-norte", name: "Café Norte", business_type: "food", currency: "MXN" },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/reports/summary") {
        return new Response(
          JSON.stringify({
            orders_count: 11,
            revenue_cents: 98500,
            items_sold: 22,
            counts: { pending: 3, preparing: 2, ready: 1 },
            low_stock_count: 4,
            out_of_stock_count: 1,
            estimated_wait_minutes: 20,
            top_products: [{ name: "Americano", qty_sold: 9 }],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ title: "Not found", status: 404 }), { status: 404 });
    });

    renderWithQuery(<ConciergePage />, "/app/concierge");

    const sidebar = screen.getByLabelText("Pulso operativo en vivo");
    await waitFor(() => {
      expect(within(sidebar).getByText("11")).toBeInTheDocument();
      expect(within(sidebar).getByText("20 min")).toBeInTheDocument();
      expect(within(sidebar).getByText("Americano")).toBeInTheDocument();
    });

    // No muestra montos financieros ni enlace a Inventario para cashier
    expect(screen.queryByText(/\$985\.00/)).toBeNull();
    expect(within(sidebar).queryByText("Ventas de hoy")).toBeNull();
    expect(within(sidebar).queryByText("Ir a Inventario")).toBeNull();
  });
});
