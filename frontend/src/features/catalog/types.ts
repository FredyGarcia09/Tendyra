import type { TenantSettings } from "@/lib/auth";

export interface PublicStore {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  currency: string;
  is_open?: boolean;
  estimated_wait_minutes?: number;
  products_count?: number;
  settings?: TenantSettings;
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
  low_stock_threshold?: number;
  attributes?: Record<string, unknown>;
  image_url: string | null;
  is_active?: boolean;
}

export type FulfillmentType = "pickup" | "delivery";
export type PaymentMethod = "cash" | "card" | "transfer";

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
  fulfillment_type?: FulfillmentType | string;
  delivery_address?: string | null;
  delivery_fee_cents?: number;
  payment_method?: PaymentMethod | string | null;
  estimated_minutes?: number;
  subtotal_cents: number;
  total_cents: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  notes?: string | null;
  placed_at: string;
  confirmed_at?: string | null;
  preparing_at?: string | null;
  ready_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  items?: PublicOrderItem[];
}

export interface PlacePublicOrderInput {
  items: Array<{
    product_id: string;
    quantity: number;
    notes?: string;
  }>;
  channel?: "web" | "concierge";
  fulfillment_type?: FulfillmentType;
  delivery_address?: string;
  payment_method?: PaymentMethod;
  customer_name: string;
  customer_phone: string;
  notes?: string;
}
