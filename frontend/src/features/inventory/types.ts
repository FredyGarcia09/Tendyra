export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  position: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  category_id: string | null;
  sku: string;
  name: string;
  description: string | null;
  price_cents: number;
  cost_cents: number | null;
  stock_qty: number;
  track_stock: boolean;
  low_stock_threshold: number;
  attributes: Record<string, unknown>;
  image_url: string | null;
  is_active: boolean;
  deleted_at: string | null;
  updated_at: string;
}

export type StockStateFilter = "" | "low" | "out" | "ok";

export interface InventorySummary {
  low_stock_count?: number;
  out_of_stock_count?: number;
}

export interface RichProductAttributes {
  unitLabel: string;
  ingredients: string[];
  tags: string[];
  specs: string[];
  prepMinutes: number | null;
  featured: boolean;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

export function readRichAttributes(
  attributes: Record<string, unknown> | undefined,
): RichProductAttributes {
  const attrs = attributes ?? {};
  const unitLabel = typeof attrs.unit_label === "string" ? attrs.unit_label : "";
  const prepRaw = attrs.prep_minutes;
  const prepMinutes =
    typeof prepRaw === "number" && Number.isFinite(prepRaw) && prepRaw > 0
      ? Math.floor(prepRaw)
      : null;

  return {
    unitLabel,
    ingredients: toStringList(attrs.ingredients),
    tags: toStringList(attrs.tags),
    specs: toStringList(attrs.specs),
    prepMinutes,
    featured: Boolean(attrs.featured),
  };
}

export type StockAdjustmentReason = "purchase" | "adjustment" | "return";

export const STOCK_REASON_LABELS: Record<StockAdjustmentReason, string> = {
  purchase: "Compra / entrada",
  adjustment: "Ajuste manual",
  return: "Devolución",
};

export interface ProductPayload {
  sku: string;
  name: string;
  category_id: string | null;
  description: string | null;
  price_cents: number;
  cost_cents: number | null;
  track_stock: boolean;
  low_stock_threshold: number;
  is_active: boolean;
  attributes: Record<string, unknown>;
}
