import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { api } from "@/lib/api";
import OrdersPage from "./index";
import type { Order } from "./types";

function renderWithQuery(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </MotionConfig>,
  );
}

const page1Order: Order = {
  id: "ord-1",
  number: 101,
  channel: "pos",
  status: "pending",
  fulfillment_type: "delivery",
  delivery_address: "Av. Reforma 123, Col. Centro",
  delivery_fee_cents: 2500,
  payment_method: "card",
  estimated_minutes: 20,
  total_cents: 11500,
  subtotal_cents: 9000,
  customer_name: "Ana López",
  customer_phone: "55 1234 5678",
  needs_review: true,
  placed_at: "2026-12-09T12:00:00Z",
  confirmed_at: "2026-12-09T12:05:00Z",
  items: [{ product_id: "p1", product_name: "Americano", quantity: 2, unit_price_cents: 4500 }],
};

const page2Order: Order = {
  id: "ord-2",
  number: 100,
  channel: "web",
  status: "confirmed",
  total_cents: 5000,
  subtotal_cents: 5000,
  customer_name: "Carlos",
  needs_review: false,
  placed_at: "2026-12-09T11:00:00Z",
};

describe("OrdersPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("paginates forward/backward with cursor stack and shows needs_review badge", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (path, query) => {
      if (path === "/orders" && !query?.cursor) {
        return {
          data: [page1Order],
          page: { next_cursor: "cur-2", has_more: true, limit: 20 },
        };
      }
      if (path === "/orders" && query?.cursor === "cur-2") {
        return {
          data: [page2Order],
          page: { next_cursor: null, has_more: false, limit: 20 },
        };
      }
      if (path === "/orders/ord-1") {
        return page1Order;
      }
      return { data: [], page: { next_cursor: null, has_more: false, limit: 20 } };
    });

    const user = userEvent.setup();
    renderWithQuery(<OrdersPage />);

    expect(await screen.findAllByText(/#101/)).not.toHaveLength(0);
    expect(screen.getAllByText("needs_review").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /Siguiente/i }));

    expect(await screen.findAllByText(/#100/)).not.toHaveLength(0);
    expect(getSpy).toHaveBeenCalledWith(
      "/orders",
      expect.objectContaining({ cursor: "cur-2", limit: 20 }),
      expect.any(AbortSignal),
    );

    await user.click(screen.getByRole("button", { name: /Anterior/i }));
    expect(await screen.findAllByText(/#101/)).not.toHaveLength(0);
  });

  it("allows advancing status and cancelling an order with confirmation", async () => {
    vi.spyOn(api, "get").mockImplementation(async (path) => {
      if (path === "/orders") {
        return { data: [page1Order], page: { next_cursor: null, has_more: false, limit: 20 } };
      }
      return page1Order;
    });
    const patchSpy = vi
      .spyOn(api, "patch")
      .mockResolvedValue({ ...page1Order, status: "confirmed" });
    const postSpy = vi
      .spyOn(api, "post")
      .mockResolvedValue({ ...page1Order, status: "cancelled" });

    const user = userEvent.setup();
    renderWithQuery(<OrdersPage />);

    const viewButtons = await screen.findAllByRole("button", { name: /Ver|Detalle/i });
    await user.click(viewButtons[0]!);

    const confirmBtn = await screen.findByRole("button", { name: "Confirmar orden" });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/orders/ord-1/status", { status: "confirmed" });
    });

    await user.click(screen.getByRole("button", { name: "Cancelar orden" }));
    await user.click(await screen.findByRole("button", { name: "Confirmar cancelación" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/orders/ord-1/cancel");
    });
  });

  it("supports ?q= search, status tab counts, pending banner and drawer timeline/delivery/payment", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (path) => {
      if (path === "/orders") {
        return {
          data: [page1Order],
          page: { next_cursor: null, has_more: false, limit: 20 },
          counts: { pending: 3, confirmed: 1, preparing: 0, ready: 0, completed: 4, cancelled: 0 },
        };
      }
      return page1Order;
    });

    const user = userEvent.setup();
    renderWithQuery(<OrdersPage />);

    expect(
      await screen.findByText("Hay 3 pedidos nuevos esperando aprobación"),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Todas.*8/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Pendientes.*3/i })).toBeInTheDocument();

    const searchInput = screen.getByLabelText("Buscar pedidos");
    await user.type(searchInput, "Ana");

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/orders",
        expect.objectContaining({ q: "Ana" }),
        expect.any(AbortSignal),
      );
    });

    const viewButtons = await screen.findAllByRole("button", { name: /Ver pedido|Detalle/i });
    await user.click(viewButtons[0]!);

    expect(await screen.findByRole("list", { name: "Progreso del pedido" })).toBeInTheDocument();
    expect(screen.getAllByText("A domicilio").length).toBeGreaterThan(0);
    expect(screen.getByText("Av. Reforma 123, Col. Centro")).toBeInTheDocument();
    expect(screen.getByText("Tarjeta")).toBeInTheDocument();
    expect(screen.getByText(/\$25\.00/)).toBeInTheDocument();
  });
});
