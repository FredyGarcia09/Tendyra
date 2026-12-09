export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "completed"
  | "cancelled";

export type OrderChannel = "pos" | "web" | "whatsapp" | "voice" | "app";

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
  total_cents: number;
  subtotal_cents: number;
  customer_name?: string | null;
  customer_phone?: string | null;
  notes?: string | null;
  needs_review: boolean;
  placed_at: string;
  items?: OrderItem[];
}

export const ORDER_STATUS_OPTIONS: { value: "" | OrderStatus; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "pending", label: "Pendiente" },
  { value: "confirmed", label: "Confirmada" },
  { value: "preparing", label: "Preparando" },
  { value: "ready", label: "Lista" },
  { value: "completed", label: "Completada" },
  { value: "cancelled", label: "Cancelada" },
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  preparing: "Preparando",
  ready: "Lista",
  completed: "Completada",
  cancelled: "Cancelada",
};

export const ORDER_STATUS_TONES: Record<OrderStatus, "neutral" | "accent" | "success" | "warning"> = {
  pending: "warning",
  confirmed: "neutral",
  preparing: "neutral",
  ready: "success",
  completed: "success",
  cancelled: "accent",
};

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  pending: { status: "confirmed", label: "Confirmar orden" },
  confirmed: { status: "preparing", label: "Pasar a preparación" },
  preparing: { status: "ready", label: "Marcar lista" },
  ready: { status: "completed", label: "Completar orden" },
};

export const CHANNEL_LABELS: Record<string, string> = {
  pos: "POS",
  web: "Web",
  whatsapp: "WhatsApp",
  voice: "Voz",
  app: "App",
};
