import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCartStore } from "./cartStore";
import CatalogPage from "./index";

function setOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value,
  });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

function renderCatalog(path = "/s/cafe-norte") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/s/:slug" element={<CatalogPage />} />
          <Route path="/" element={<div>Inicio</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Catálogo público /s/:slug", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setOnline(true);
    useCartStore.setState({ carts: {}, pendingKeys: {} });
  });

  it("muestra estado 404 elegante cuando la tienda no existe", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ type: "about:blank", title: "Not Found", status: 404 }), {
        status: 404,
        headers: { "Content-Type": "application/problem+json" },
      }),
    );

    renderCatalog("/s/no-existe");

    await waitFor(() => {
      expect(screen.getByText("Tienda no disponible")).toBeInTheDocument();
    });
    expect(screen.getByText(/\/no-existe/)).toBeInTheDocument();
  });

  it("muestra estado offline amable cuando no hay conexión ni caché", async () => {
    setOnline(false);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    renderCatalog("/s/cafe-norte");

    await waitFor(() => {
      expect(screen.getByText("Estás sin conexión")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("carga catálogo paginado, agrega al carrito y envía orden web con Idempotency-Key", async () => {
    const user = userEvent.setup();

    const store = {
      id: "t-1",
      slug: "cafe-norte",
      name: "Café Norte",
      business_type: "Café de especialidad",
      currency: "MXN",
    };

    const categories = {
      data: [
        { id: "cat-1", name: "Bebidas", slug: "bebidas", position: 1, is_active: true },
        { id: "cat-2", name: "Panadería", slug: "panaderia", position: 2, is_active: true },
      ],
    };

    const page1 = {
      data: [
        {
          id: "prod-1",
          category_id: "cat-1",
          sku: "ESP-01",
          name: "Espresso Doble",
          description: "Extracción intensa",
          price_cents: 4500,
          image_url: null,
        },
      ],
      page: { next_cursor: "cur-2", has_more: true, limit: 20 },
    };

    const page2 = {
      data: [
        {
          id: "prod-2",
          category_id: "cat-2",
          sku: "PAN-01",
          name: "Croissant de mantequilla",
          description: "Horneado al día",
          price_cents: 5500,
          image_url: null,
        },
      ],
      page: { next_cursor: null, has_more: false, limit: 20 },
    };

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/v1/public/stores/cafe-norte") {
        return new Response(JSON.stringify(store), { status: 200 });
      }
      if (url === "/api/v1/public/stores/cafe-norte/categories") {
        return new Response(JSON.stringify(categories), { status: 200 });
      }
      if (url.startsWith("/api/v1/public/stores/cafe-norte/products")) {
        const parsed = new URL(url, "http://localhost");
        const cursor = parsed.searchParams.get("cursor");
        return new Response(JSON.stringify(cursor === "cur-2" ? page2 : page1), { status: 200 });
      }
      if (url === "/api/v1/public/stores/cafe-norte/orders" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            id: "ord-1",
            number: 42,
            channel: "web",
            status: "pending",
            subtotal_cents: 9000,
            total_cents: 9000,
            customer_name: "Valeria Mendoza",
            customer_phone: "5512345678",
            placed_at: "2026-12-09T20:00:00Z",
            items: [
              {
                id: "oi-1",
                product_id: "prod-1",
                product_name: "Espresso Doble",
                quantity: 2,
                unit_price_cents: 4500,
                line_total_cents: 9000,
              },
            ],
          }),
          { status: 201 },
        );
      }
      return new Response(JSON.stringify({ title: "Not found", status: 404 }), { status: 404 });
    });

    renderCatalog("/s/cafe-norte");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Café Norte" })).toBeInTheDocument();
      expect(screen.getByText("Espresso Doble")).toBeInTheDocument();
    });

    // Cargar página siguiente
    await user.click(screen.getByRole("button", { name: "Cargar más productos" }));
    await waitFor(() => {
      expect(screen.getByText("Croissant de mantequilla")).toBeInTheDocument();
    });

    // Agregar 2 unidades de Espresso Doble
    await user.click(screen.getByRole("button", { name: "Agregar Espresso Doble al carrito" }));
    await user.click(screen.getByRole("button", { name: "Aumentar cantidad de Espresso Doble" }));

    // Abrir carrito
    await user.click(screen.getByRole("button", { name: /Abrir carrito \(2 artículos\)/i }));

    const dialog = screen.getByRole("dialog", { name: "Tu pedido" });
    await user.type(within(dialog).getByLabelText("Nombre completo"), "Valeria Mendoza");
    await user.type(within(dialog).getByLabelText("Teléfono (WhatsApp)"), "5512345678");
    await user.type(within(dialog).getByLabelText("Notas del pedido (opcional)"), "Para llevar");

    await user.click(within(dialog).getByRole("button", { name: "Confirmar pedido" }));

    // Verificar ticket de confirmación
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Orden confirmada" })).toBeInTheDocument();
    });
    expect(screen.getByText("#0042")).toBeInTheDocument();

    const orderCall = fetchSpy.mock.calls.find(
      ([u, opts]) => u === "/api/v1/public/stores/cafe-norte/orders" && opts?.method === "POST",
    );
    expect(orderCall).toBeDefined();
    const headers = orderCall?.[1]?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{8,}$/i);
  });
});
