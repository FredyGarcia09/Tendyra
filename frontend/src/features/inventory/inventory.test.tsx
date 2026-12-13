import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { api } from "@/lib/api";
import { CategoryDialog } from "./CategoryDialog";
import InventoryPage from "./index";
import { ProductDrawer } from "./ProductDrawer";
import { StockAdjustmentDialog } from "./StockAdjustmentDialog";
import { productFormSchema } from "./schemas";
import type { Category, Product } from "./types";

vi.mock("@/lib/sync", () => ({
  pullProducts: vi.fn().mockResolvedValue(0),
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 100,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        key: index,
        index,
        start: index * 100,
      })),
    measureElement: () => undefined,
  }),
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

  it("renders KPIs, filters by stock_state and runs quick +1/-1 stock adjustment", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (path) => {
      if (path === "/categories") {
        return {
          data: [{ id: "cat-1", name: "Bebidas", slug: "bebidas", position: 0, is_active: true }],
        };
      }
      if (path === "/reports/summary") {
        return { low_stock_count: 2, out_of_stock_count: 1 };
      }
      return {
        data: [sampleProduct],
        page: { next_cursor: null, has_more: false, limit: 25 },
      };
    });
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({ ok: true });

    const user = userEvent.setup();
    renderWithQuery(<InventoryPage />);

    expect(await screen.findByText("Espresso")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByText("Activos")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sumar una existencia a Espresso" }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/products/prod-1/stock-adjustments", {
        qty_delta: 1,
        reason: "adjustment",
      });
    });

    await user.selectOptions(screen.getByLabelText("Filtrar por existencia"), "low");
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/products",
        expect.objectContaining({ stock_state: "low" }),
        expect.any(AbortSignal),
      );
    });
  });

  it("creates, renames and deletes categories in CategoryDialog", async () => {
    const cat: Category = { id: "cat-1", name: "Bebidas", slug: "bebidas", position: 0, is_active: true };
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({
      id: "cat-2",
      name: "Postres",
      slug: "postres",
      position: 1,
      is_active: true,
    });
    const patchSpy = vi.spyOn(api, "patch").mockResolvedValue({ ...cat, name: "Café" });
    const delSpy = vi.spyOn(api, "del").mockResolvedValue(undefined);

    const user = userEvent.setup();
    renderWithQuery(<CategoryDialog open categories={[cat]} onClose={vi.fn()} />);

    await user.type(screen.getByLabelText("Nueva categoría"), "Postres");
    await user.click(screen.getByRole("button", { name: /Crear/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/categories", { name: "Postres", position: 1 });
    });

    await user.click(screen.getByRole("button", { name: "Renombrar Bebidas" }));
    const renameInput = screen.getByLabelText("Nuevo nombre para Bebidas");
    await user.clear(renameInput);
    await user.type(renameInput, "Café");
    await user.click(screen.getByRole("button", { name: "Guardar nombre" }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/categories/cat-1", { name: "Café" });
    });

    await user.click(screen.getByRole("button", { name: "Eliminar Bebidas" }));
    await waitFor(() => {
      expect(delSpy).toHaveBeenCalledWith("/categories/cat-1");
    });
  });

  it("saves rich product attributes in ProductDrawer", async () => {
    const postSpy = vi.spyOn(api, "post").mockResolvedValue(sampleProduct);
    const user = userEvent.setup();

    renderWithQuery(
      <ProductDrawer
        open
        product={null}
        categories={[]}
        onClose={vi.fn()}
        onOpenNewCategory={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("SKU"), "PIZ-01");
    await user.type(screen.getByLabelText("Precio (MXN)"), "219.00");
    await user.type(screen.getByLabelText("Nombre"), "Pizza Margarita");
    const unitInput = screen.getByLabelText("Presentación");
    await user.clear(unitInput);
    await user.type(unitInput, "Pizza 32 cm");
    await user.type(screen.getByLabelText("Ingredientes o material"), "Tomate, mozzarella");
    await user.type(screen.getByLabelText("Etiquetas"), "Vegetariano, Favorito");
    await user.type(screen.getByLabelText("Detalles breves"), "Masa madre 48 h");
    const prepInput = screen.getByLabelText("Preparación (min)");
    await user.clear(prepInput);
    await user.type(prepInput, "15");
    await user.click(screen.getByLabelText("Destacar en recomendaciones del Concierge"));

    await user.click(screen.getByRole("button", { name: "Crear producto" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/products",
        expect.objectContaining({
          sku: "PIZ-01",
          name: "Pizza Margarita",
          attributes: {
            unit_label: "Pizza 32 cm",
            ingredients: ["Tomate", "mozzarella"],
            tags: ["Vegetariano", "Favorito"],
            specs: ["Masa madre 48 h"],
            prep_minutes: 15,
            featured: true,
          },
        }),
      );
    });
  });
});
