import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { api } from "@/lib/api";
import { StockAdjustmentDialog } from "./StockAdjustmentDialog";
import { productFormSchema } from "./schemas";
import type { Product } from "./types";

vi.mock("@/lib/sync", () => ({
  pullProducts: vi.fn().mockResolvedValue(0),
}));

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

const sampleProduct: Product = {
  id: "prod-1",
  category_id: null,
  sku: "ESP-01",
  name: "Espresso",
  description: null,
  price_cents: 4000,
  cost_cents: 1200,
  stock_qty: 4,
  track_stock: true,
  low_stock_threshold: 5,
  attributes: {},
  image_url: null,
  is_active: true,
  deleted_at: null,
  updated_at: "2026-12-09T00:00:00Z",
};

describe("Inventory schemas & StockAdjustmentDialog", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("validates product form schema with MXN decimal price", () => {
    const valid = productFormSchema.safeParse({
      sku: "CAF-01",
      name: "Latte",
      category_id: "",
      description: "",
      price: "65.50",
      cost: "",
      track_stock: true,
      low_stock_threshold: "5",
      is_active: true,
    });
    expect(valid.success).toBe(true);

    const invalid = productFormSchema.safeParse({
      sku: "",
      name: "Latte",
      category_id: "",
      description: "",
      price: "abc",
      cost: "",
      track_stock: true,
      low_stock_threshold: "5",
      is_active: true,
    });
    expect(invalid.success).toBe(false);
  });

  it("submits stock adjustment and shows resulting stock preview", async () => {
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    const user = userEvent.setup();

    renderWithQuery(<StockAdjustmentDialog product={sampleProduct} onClose={onClose} />);

    const qtyInput = await screen.findByLabelText(/Variación de unidades/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "6");

    expect(screen.getByText("10")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Aplicar ajuste" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/products/prod-1/stock-adjustments", {
        qty_delta: 6,
        reason: "purchase",
      });
      expect(onClose).toHaveBeenCalled();
    });
  });
});
