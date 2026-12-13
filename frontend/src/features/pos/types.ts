import type { OrderPayload } from "@/lib/outbox";

export type PaymentMethod = "cash" | "card" | "transfer";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
};

export interface PosOrderPayload extends OrderPayload {
  channel: "pos";
  payment_method: PaymentMethod;
  initial_status: "completed";
}

export interface CartItem {
  product_id: string;
  name: string;
  sku: string;
  price_cents: number;
  quantity: number;
  notes: string;
  track_stock: boolean;
  stock_qty: number;
}

export interface TicketItem {
  product_id: string;
  name: string;
  quantity: number;
  unit_price_cents: number;
  notes?: string;
}

export interface TicketReceipt {
  id: string;
  orderNumber: number | null;
  offline: boolean;
  placedAt: string;
  paymentMethod: PaymentMethod;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  totalCents: number;
  items: TicketItem[];
}

export interface ServerOrderItem {
  product_id?: string;
  product_name?: string;
  name?: string;
  quantity: number;
  unit_price_cents?: number;
  total_cents?: number;
  notes?: string;
}

export interface ServerOrder {
  id: string;
  number: number;
  channel: string;
  status: string;
  payment_method?: string | null;
  total_cents: number;
  subtotal_cents: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  needs_review: boolean;
  placed_at: string;
  items?: ServerOrderItem[];
}
