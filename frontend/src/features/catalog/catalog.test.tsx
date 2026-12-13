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
      business_type: "food",
      currency: "MXN",
      is_open: true,
      estimated_wait_minutes: 18,
      products_count: 2,
      settings: {
        tagline: "Tostado diario de altura",
        address: "Av. Reforma 120, Centro",
        hours: "Lun–Dom 8:00–21:00",
        phone: "55 5555 0101",
        monogram: "CN",
        delivery_enabled: true,
        pickup_enabled: true,
        delivery_fee_cents: 3500,
        free_delivery_threshold_cents: 30000,
      },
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
          stock_qty: 3,
          track_stock: true,
          low_stock_threshold: 5,
          attributes: {
            unit_label: "Taza 60 ml",
            tags: ["De la casa"],
            specs: ["100% Arábica", "Tueste medio"],
          },
          image_url: null,
        },
        {
          id: "prod-out",
          category_id: "cat-2",
          sku: "BOL-01",
          name: "Bollo de cardamomo",
          description: "Edición matutina",
          price_cents: 4800,
          stock_qty: 0,
          track_stock: true,
          low_stock_threshold: 3,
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
            fulfillment_type: "delivery",
            delivery_address: "Calle Roble 45, Col. Juárez",
            delivery_fee_cents: 3500,
            payment_method: "card",
            estimated_minutes: 18,
            subtotal_cents: 9000,
            total_cents: 12500,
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

    // Hero editorial y tarjeta "Hoy en la sucursal"
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Café Norte" })).toBeInTheDocument();
      expect(screen.getByText("Abierto ahora")).toBeInTheDocument();
      expect(screen.getByText("Tostado diario de altura")).toBeInTheDocument();
      expect(screen.getByText("Hoy en la sucursal")).toBeInTheDocument();
    });
    expect(screen.getAllByText("Av. Reforma 120, Centro").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Lun–Dom 8:00–21:00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("55 5555 0101").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/desde \$300\.00/)).toBeInTheDocument();

    // ProductCard: unit_label, tags, specs, stock bajo y agotado
    expect(await screen.findByText("Taza 60 ml")).toBeInTheDocument();
    expect(screen.getByText("De la casa")).toBeInTheDocument();
    expect(screen.getByText("100% Arábica")).toBeInTheDocument();
    expect(screen.getByText(/Quedan 3/)).toBeInTheDocument();
    expect(screen.getByText("Agotado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Agregar Bollo de cardamomo al carrito" })).toBeDisabled();

    // Cargar página siguiente
    await user.click(screen.getByRole("button", { name: "Cargar más productos" }));
    await waitFor(() => {
      expect(screen.getByText("Croissant de mantequilla")).toBeInTheDocument();
    });

    // Agregar 2 unidades de Espresso Doble
    await user.click(screen.getByRole("button", { name: "Agregar Espresso Doble al carrito" }));
    await user.click(screen.getByRole("button", { name: "Aumentar cantidad de Espresso Doble" }));

    // Abrir carrito y seleccionar entrega a domicilio
    await user.click(screen.getByRole("button", { name: /Abrir carrito \(2 artículos\)/i }));
    const dialog = screen.getByRole("dialog", { name: "Tu pedido" });

    // Seleccionar delivery -> exige delivery_address y muestra preview de delivery_fee_cents
    await user.click(within(dialog).getByRole("button", { name: "A domicilio" }));
    expect(within(dialog).getByText("Envío estimado")).toBeInTheDocument();
    expect(within(dialog).getByText("$35.00")).toBeInTheDocument();

    // Intentar enviar sin dirección muestra error obligatorio
    await user.type(within(dialog).getByLabelText("Nombre completo"), "Valeria Mendoza");
    await user.type(within(dialog).getByLabelText("Teléfono (WhatsApp)"), "5512345678");
    await user.click(within(dialog).getByRole("button", { name: "Confirmar pedido" }));
    await waitFor(() => {
      expect(within(dialog).getByText(/dirección completa/i)).toBeInTheDocument();
    });

    await user.type(within(dialog).getByLabelText("Dirección de entrega"), "Calle Roble 45, Col. Juárez");
    await user.selectOptions(within(dialog).getByLabelText("Método de pago (opcional)"), "card");
    await user.type(within(dialog).getByLabelText("Notas del pedido (opcional)"), "Para llevar");

    await user.click(within(dialog).getByRole("button", { name: "Confirmar pedido" }));

    // Verificar ticket de confirmación con estimated_minutes, fulfillment_type, delivery_fee y total servidor
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Orden confirmada" })).toBeInTheDocument();
    });
    const ticket = screen.getByRole("dialog", { name: "Orden confirmada" });
    expect(within(ticket).getByText("#0042")).toBeInTheDocument();
    expect(within(ticket).getByText("A domicilio")).toBeInTheDocument();
    expect(within(ticket).getByText(/Espera estimada: 18 min/)).toBeInTheDocument();
    expect(within(ticket).getByText("$35.00")).toBeInTheDocument();
    expect(within(ticket).getByText("$125.00")).toBeInTheDocument();

    const orderCall = fetchSpy.mock.calls.find(
      ([u, opts]) => u === "/api/v1/public/stores/cafe-norte/orders" && opts?.method === "POST",
    );
    expect(orderCall).toBeDefined();
    const headers = orderCall?.[1]?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{8,}$/i);
    const sentBody = JSON.parse(String(orderCall?.[1]?.body));
    expect(sentBody).toMatchObject({
      channel: "web",
      fulfillment_type: "delivery",
      delivery_address: "Calle Roble 45, Col. Juárez",
      payment_method: "card",
    });
  });

  it("bloquea el envío en CartDrawer cuando la sucursal está cerrada (is_open: false)", async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/v1/public/stores/cafe-norte") {
        return new Response(
          JSON.stringify({
            id: "t-1",
            slug: "cafe-norte",
            name: "Café Norte",
            business_type: "food",
            currency: "MXN",
            is_open: false,
            settings: { pickup_enabled: true, delivery_enabled: false },
          }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/public/stores/cafe-norte/categories") {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.startsWith("/api/v1/public/stores/cafe-norte/products")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "prod-1",
                category_id: null,
                sku: "ESP-01",
                name: "Espresso",
                description: null,
                price_cents: 4500,
                image_url: null,
              },
            ],
            page: { next_cursor: null, has_more: false, limit: 20 },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ title: "Not found", status: 404 }), { status: 404 });
    });

    renderCatalog("/s/cafe-norte");

    await waitFor(() => {
      expect(screen.getByText("Cerrado")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Agregar Espresso al carrito" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Agregar Espresso al carrito" }));
    await user.click(screen.getByRole("button", { name: /Abrir carrito \(1 artículos\)/i }));

    const dialog = screen.getByRole("dialog", { name: "Tu pedido" });
    expect(within(dialog).getByText("Sucursal cerrada por el momento")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Sucursal cerrada" })).toBeDisabled();
  });

  it("OrderLookupDialog exige número + teléfono (≥4 dígitos) y maneja 200, 404 y 429", async () => {
    const user = userEvent.setup();

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/v1/public/stores/cafe-norte") {
        return new Response(
          JSON.stringify({
            id: "t-1",
            slug: "cafe-norte",
            name: "Café Norte",
            business_type: "food",
            currency: "MXN",
            is_open: true,
          }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/public/stores/cafe-norte/categories") {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.startsWith("/api/v1/public/stores/cafe-norte/products")) {
        return new Response(
          JSON.stringify({ data: [], page: { next_cursor: null, has_more: false, limit: 20 } }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/public/stores/cafe-norte/orders/lookup?number=42&phone=5678") {
        return new Response(
          JSON.stringify({
            id: "ord-42",
            number: 42,
            channel: "web",
            status: "preparing",
            fulfillment_type: "pickup",
            estimated_minutes: 12,
            subtotal_cents: 9000,
            delivery_fee_cents: 0,
            total_cents: 9000,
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
          { status: 200 },
        );
      }
      if (url === "/api/v1/public/stores/cafe-norte/orders/lookup?number=99&phone=0000") {
        return new Response(JSON.stringify({ title: "Not Found", status: 404 }), { status: 404 });
      }
      if (url === "/api/v1/public/stores/cafe-norte/orders/lookup?number=88&phone=1111") {
        return new Response(JSON.stringify({ title: "Too Many Requests", status: 429 }), { status: 429 });
      }
      return new Response(JSON.stringify({ title: "Not Found", status: 404 }), { status: 404 });
    });

    renderCatalog("/s/cafe-norte");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Consultar pedido" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Consultar pedido" }));
    const dialog = screen.getByRole("dialog", { name: "Consultar pedido" });

    // Validación: sin número y con teléfono < 4 dígitos NO dispara fetch
    await user.type(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"), "123");
    await user.click(within(dialog).getByRole("button", { name: "Buscar pedido" }));

    expect(within(dialog).getByText("Ingresa el número de pedido (ej. 42).")).toBeInTheDocument();
    expect(within(dialog).getByText("Ingresa al menos los últimos 4 dígitos de tu teléfono.")).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(([u]) => String(u).includes("/orders/lookup")),
    ).toBe(false);

    // Consulta exitosa (200)
    await user.type(within(dialog).getByLabelText("Número de pedido"), "#42");
    await user.clear(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"));
    await user.type(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"), "5678");
    await user.click(within(dialog).getByRole("button", { name: "Buscar pedido" }));

    await waitFor(() => {
      expect(within(dialog).getByText("#0042")).toBeInTheDocument();
    });
    expect(within(dialog).getByText("En preparación")).toBeInTheDocument();
    expect(within(dialog).getByText("Espresso Doble")).toBeInTheDocument();
    expect(within(dialog).getAllByText("$90.00").length).toBeGreaterThanOrEqual(1);

    // Consulta 404
    await user.clear(within(dialog).getByLabelText("Número de pedido"));
    await user.type(within(dialog).getByLabelText("Número de pedido"), "99");
    await user.clear(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"));
    await user.type(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"), "0000");
    await user.click(within(dialog).getByRole("button", { name: "Buscar pedido" }));

    await waitFor(() => {
      expect(within(dialog).getByRole("alert")).toHaveTextContent(/No encontramos un pedido/);
    });

    // Consulta 429
    await user.clear(within(dialog).getByLabelText("Número de pedido"));
    await user.type(within(dialog).getByLabelText("Número de pedido"), "88");
    await user.clear(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"));
    await user.type(within(dialog).getByLabelText("Teléfono (mín. 4 dígitos)"), "1111");
    await user.click(within(dialog).getByRole("button", { name: "Buscar pedido" }));

    await waitFor(() => {
      expect(within(dialog).getByRole("alert")).toHaveTextContent(/demasiadas consultas/i);
    });
  });
});
