export type BusinessKind = "pizzeria" | "taqueria" | "cafeteria" | "boutique";

export type StaffRole = "propietario" | "encargado" | "cajero";

export interface Business {
  slug: string;
  name: string;
  shortName: string;
  kind: BusinessKind;
  businessType: string;
  tagline: string;
  description: string;
  address: string;
  phone: string;
  hours: string;
  closingNote: string;
  open: boolean;
  prepBaseMinutes: number;
  prepMinutesPerOrder: number;
  deliveryFeeCents: number;
  freeDeliveryThresholdCents: number | null;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  rating: number;
  reviewCount: number;
  monogram: string;
  highlights: string[];
  staff: Record<StaffRole, string>;
  orderStart: number;
  menuLead: string;
}

export interface Category {
  id: string;
  businessSlug: string;
  name: string;
  description: string;
  position: number;
}

export interface Product {
  id: string;
  businessSlug: string;
  categoryId: string;
  name: string;
  description: string;
  priceCents: number;
  unitLabel: string;
  ingredients: string[];
  tags: string[];
  specs: string[];
  available: boolean;
  trackStock: boolean;
  stock: number;
  lowStockThreshold: number;
  prepMinutes: number;
  featured: boolean;
}

export type OrderStatus = "pendiente" | "en_preparacion" | "lista" | "entregada" | "cancelada";

export type OrderChannel = "catalogo" | "concierge" | "mostrador" | "whatsapp";

export type DeliveryType = "domicilio" | "recoger";

export type PaymentMethod = "efectivo" | "tarjeta" | "transferencia";

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  notes?: string;
}

export interface Order {
  id: string;
  number: number;
  businessSlug: string;
  channel: OrderChannel;
  status: OrderStatus;
  deliveryType: DeliveryType;
  customerName: string;
  customerPhone: string;
  address?: string;
  notes?: string;
  items: OrderItem[];
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  createdAt: string;
  approvedAt?: string;
  readyAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  estimatedMinutes: number;
  stockApplied: boolean;
  paymentMethod?: PaymentMethod;
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export type Carts = Record<string, CartLine[]>;

export interface ChatMessage {
  id: string;
  role: "cliente" | "concierge";
  text: string;
  createdAt: string;
}

export type ChatStage = "idle" | "recopilando" | "entrega" | "nombre" | "telefono" | "direccion" | "confirmacion";

export interface ChatDraftItem {
  productId: string;
  quantity: number;
}

export interface ChatDraft {
  items: ChatDraftItem[];
  deliveryType?: DeliveryType;
  customerName?: string;
  customerPhone?: string;
  address?: string;
  notes?: string;
}

export interface ChatMemory {
  stage: ChatStage;
  draft: ChatDraft | null;
  lastOrderNumber: number | null;
}

export interface ChatThread {
  messages: ChatMessage[];
  memory: ChatMemory;
}

export interface Session {
  businessSlug: string;
  role: StaffRole;
}

export interface DemoState {
  version: number;
  seededAt: string;
  businesses: Business[];
  categories: Category[];
  products: Product[];
  orders: Order[];
  carts: Carts;
  chats: Record<string, ChatThread>;
  session: Session | null;
}

export interface PlaceOrderInput {
  businessSlug: string;
  items: Array<{ productId: string; quantity: number; notes?: string }>;
  channel: OrderChannel;
  status?: "pendiente" | "entregada";
  deliveryType?: DeliveryType;
  customerName?: string;
  customerPhone?: string;
  address?: string;
  notes?: string;
  paymentMethod?: PaymentMethod;
  applyStock?: boolean;
}

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  propietario: "Propietario",
  encargado: "Encargado",
  cajero: "Cajero",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: "Pendiente",
  en_preparacion: "En preparación",
  lista: "Lista",
  entregada: "Entregada",
  cancelada: "Cancelada",
};

export const ORDER_CHANNEL_LABELS: Record<OrderChannel, string> = {
  catalogo: "Catálogo web",
  concierge: "Concierge",
  mostrador: "Mostrador",
  whatsapp: "WhatsApp",
};

export const DELIVERY_LABELS: Record<DeliveryType, string> = {
  domicilio: "A domicilio",
  recoger: "Recoger en sucursal",
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export const ORDER_FLOW: OrderStatus[] = ["pendiente", "en_preparacion", "lista", "entregada"];
