export interface Category {
  id: string;
  name: string;
  slug: string;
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
