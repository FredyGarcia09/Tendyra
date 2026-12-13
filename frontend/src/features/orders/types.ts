import type { Paged } from "@/lib/api";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "completed"
  | "cancelled";

export type OrderChannel = "pos" | "web" | "concierge" | "whatsapp" | "voice" | "app";

export type FulfillmentType = "pickup" | "delivery";

export type PaymentMethod = "cash" | "card" | "transfer";

export interface OrderItem {
  id?: string;
  product_id?: string;
  product_name?: string;
  name?: string;
  sku?: string;
  quantity: number;
  unit_price_cents?: number;
  total_cents?: number;
  notes?: string | null;
}

export interface Order {
  id: string;
  number: number;
  channel: OrderChannel | string;
  status: OrderStatus;
  fulfillment_type?: FulfillmentType | string | null;
  delivery_address?: string | null;
  delivery_fee_cents?: number | null;
  payment_method?: PaymentMethod | string | null;
  estimated_minutes?: number | null;
  total_cents: number;
  subtotal_cents: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  notes?: string | null;
  needs_review: boolean;
  placed_at: string;
  confirmed_at?: string | null;
  preparing_at?: string | null;
  ready_at?: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  items?: OrderItem[];
}

export type OrderStatusCounts = Partial<Record<OrderStatus, number>> & {
  all?: number;
  total?: number;
};

export interface OrdersPagedResponse extends Paged<Order> {
  counts?: OrderStatusCounts;
}

export const ORDER_STATUS_OPTIONS: { value: "" | OrderStatus; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "pending", label: "Pendientes" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "preparing", label: "En preparación" },
  { value: "ready", label: "Listas" },
  { value: "completed", label: "Completadas" },
  { value: "cancelled", label: "Canceladas" },
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  preparing: "En preparación",
  ready: "Lista",
  completed: "Completada",
  cancelled: "Cancelada",
};

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  pending: { status: "confirmed", label: "Confirmar orden" },
  confirmed: { status: "preparing", label: "Pasar a preparación" },
  preparing: { status: "ready", label: "Marcar lista" },
  ready: { status: "completed", label: "Completar orden" },
};

export const FULFILLMENT_LABELS: Record<string, string> = {
  pickup: "Para recoger",
  delivery: "A domicilio",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
};

export const CHANNEL_LABELS: Record<string, string> = {
  pos: "Mostrador",
  web: "Catálogo web",
  concierge: "Concierge",
  whatsapp: "WhatsApp",
  voice: "Voz",
  app: "App",
};
