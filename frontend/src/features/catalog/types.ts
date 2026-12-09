export interface PublicStore {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  currency: string;
}

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  position: number;
  is_active: boolean;
}

export interface PublicProduct {
  id: string;
  category_id: string | null;
  sku: string;
  name: string;
  description: string | null;
  price_cents: number;
  stock_qty?: number;
  track_stock?: boolean;
  attributes?: Record<string, unknown>;
  image_url: string | null;
  is_active?: boolean;
}

export interface PublicOrderItem {
  id?: string;
  product_id: string;
  product_name?: string;
  name?: string;
  quantity: number;
  unit_price_cents?: number;
  line_total_cents?: number;
  notes?: string | null;
}

export interface PublicOrder {
  id: string;
  number: number;
  channel: string;
  status: string;
  total_cents: number;
  subtotal_cents: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  notes?: string | null;
  placed_at: string;
  items?: PublicOrderItem[];
}

export interface PlacePublicOrderInput {
  items: Array<{
    product_id: string;
    quantity: number;
    notes?: string;
  }>;
  customer_name: string;
  customer_phone: string;
  notes?: string;
}
