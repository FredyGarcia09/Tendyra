import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { api } from "@/lib/api";
import { db, type LocalCategory, type LocalProduct } from "@/lib/db";
import { usePosCart } from "./cartStore";
import PosPage from "./index";

vi.mock("@/lib/sync", () => ({
  syncNow: vi.fn().mockResolvedValue(undefined),
  pullProducts: vi.fn().mockResolvedValue(0),
}));

function makeProduct(overrides: Partial<LocalProduct> = {}): LocalProduct {
  return {
    id: overrides.id ?? "prod-1",
    category_id: overrides.category_id ?? "cat-1",
    sku: overrides.sku ?? "SKU-001",
    name: overrides.name ?? "Café Americano",
    description: overrides.description ?? "Taza 12 oz",
    price_cents: overrides.price_cents ?? 4500,
    cost_cents: null,
    stock_qty: overrides.stock_qty ?? 10,
    track_stock: overrides.track_stock ?? true,
    low_stock_threshold: overrides.low_stock_threshold ?? 3,
    attributes: {},
    image_url: null,
    is_active: overrides.is_active ?? true,
    deleted_at: overrides.deleted_at ?? null,
    updated_at: "2026-12-01T00:00:00Z",
  };
}

describe("POS cart & offline checkout", () => {
  beforeEach(async () => {
    usePosCart.getState().clear();
    await db.products.clear();
    await db.categories.clear();
    await db.outbox.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("manages cart quantities and item notes in Zustand", () => {
    const product = makeProduct();
    usePosCart.getState().addProduct(product);
    usePosCart.getState().addProduct(product);
    usePosCart.getState().setItemNotes(product.id, "Sin azúcar");

    let state = usePosCart.getState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0]?.quantity).toBe(2);
    expect(state.items[0]?.notes).toBe("Sin azúcar");

    usePosCart.getState().decrement(product.id);
    expect(usePosCart.getState().items[0]?.quantity).toBe(1);

    usePosCart.getState().decrement(product.id);
    state = usePosCart.getState();
    expect(state.items).toHaveLength(0);
  });

  it("filters Dexie products locally and queues offline order in outbox with ticket modal", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    const cat1: LocalCategory = { id: "cat-1", name: "Bebidas", slug: "bebidas", position: 1, is_active: true };
    const cat2: LocalCategory = { id: "cat-2", name: "Pan", slug: "pan", position: 2, is_active: true };
    await db.categories.bulkPut([cat1, cat2]);
    await db.products.bulkPut([
      makeProduct({ id: "p1", category_id: "cat-1", sku: "CAF-1", name: "Americano", price_cents: 4500 }),
      makeProduct({ id: "p2", category_id: "cat-2", sku: "PAN-1", name: "Concha vainilla", price_cents: 2500 }),
    ]);

    const user = userEvent.setup();
    render(
      <MotionConfig reducedMotion="user">
        <PosPage />
      </MotionConfig>,
    );

    expect(await screen.findByText("Americano")).toBeInTheDocument();
    expect(screen.getByText("Concha vainilla")).toBeInTheDocument();

    const searchInput = screen.getByLabelText("Buscar productos en POS");
    await user.type(searchInput, "Americano");

    await waitFor(() => {
      expect(screen.queryByText("Concha vainilla")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Americano")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Agregar Americano" }));
    await user.click(screen.getByRole("button", { name: "Tarjeta" }));
    await user.click(screen.getByRole("button", { name: /Cobrar \(modo offline\)/i }));

    await waitFor(async () => {
      const queued = await db.outbox.toArray();
      expect(queued).toHaveLength(1);
      expect(queued[0]?.status).toBe("pending");
      expect(queued[0]?.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/i);
      const payload = queued[0]?.payload as {
        offline?: boolean;
        channel?: string;
        payment_method?: string;
        initial_status?: string;
        items?: { product_id: string; quantity: number }[];
      };
      expect(payload.offline).toBe(true);
      expect(payload.channel).toBe("pos");
      expect(payload.payment_method).toBe("card");
      expect(payload.initial_status).toBe("completed");
      expect(payload.items).toEqual([{ product_id: "p1", quantity: 1 }]);
    });

    expect(await screen.findByRole("dialog", { name: "Ticket impreso" })).toBeInTheDocument();
    expect(screen.getByText("En cola offline")).toBeInTheDocument();
    expect(screen.getByText("Pago: Tarjeta")).toBeInTheDocument();
  });

  it("sends payment_method, channel and initial_status to /orders when online", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    vi.spyOn(api, "get").mockResolvedValue({ data: [] });
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({
      id: "ord-online-1",
      number: 55,
      channel: "pos",
      status: "completed",
      payment_method: "transfer",
      total_cents: 4500,
      subtotal_cents: 4500,
      needs_review: false,
      placed_at: "2026-12-10T10:00:00Z",
    });

    await db.products.put(
      makeProduct({ id: "p1", sku: "CAF-1", name: "Americano", price_cents: 4500 }),
    );

    const user = userEvent.setup();
    render(
      <MotionConfig reducedMotion="user">
        <PosPage />
      </MotionConfig>,
    );

    expect(await screen.findByText("Americano")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Agregar Americano" }));
    await user.click(screen.getByRole("button", { name: "Transferencia" }));
    await user.click(screen.getByRole("button", { name: /^Cobrar$/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/orders",
        expect.objectContaining({
          channel: "pos",
          payment_method: "transfer",
          initial_status: "completed",
          offline: false,
        }),
        expect.objectContaining({
          headers: expect.objectContaining({ "Idempotency-Key": expect.any(String) }),
        }),
      );
    });

    expect(await screen.findByRole("dialog", { name: "Ticket impreso" })).toBeInTheDocument();
    expect(screen.getByText("Pago: Transferencia")).toBeInTheDocument();
  });
});
