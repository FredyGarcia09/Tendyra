import { useSyncExternalStore } from "react";
import { createDemoState, DEMO_VERSION } from "@/data/seed";
import type {
  Business,
  Category,
  ChatMemory,
  ChatMessage,
  ChatThread,
  DemoState,
  Order,
  PlaceOrderInput,
  Product,
  Session,
  StaffRole,
} from "@/data/types";
import { nextOrderNumber, resolveOrderTotals } from "@/lib/orders";

const STORAGE_KEY = "tendyra-demo-v1";

const listeners = new Set<() => void>();

function safeParse(raw: string | null): DemoState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DemoState>;
    if (
      parsed.version !== DEMO_VERSION ||
      !Array.isArray(parsed.businesses) ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.orders)
    ) {
      return null;
    }
    return {
      version: DEMO_VERSION,
      seededAt: typeof parsed.seededAt === "string" ? parsed.seededAt : new Date().toISOString(),
      businesses: parsed.businesses,
      categories: parsed.categories,
      products: parsed.products,
      orders: parsed.orders,
      carts: parsed.carts && typeof parsed.carts === "object" ? parsed.carts : {},
      chats: parsed.chats && typeof parsed.chats === "object" ? parsed.chats : {},
      session: parsed.session ?? null,
    };
  } catch {
    return null;
  }
}

function loadState(): DemoState {
  if (typeof window === "undefined") return createDemoState();
  return safeParse(window.localStorage.getItem(STORAGE_KEY)) ?? createDemoState();
}

let state: DemoState = loadState();

function persist(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* El navegador puede bloquear el almacenamiento; la sesión sigue en memoria. */
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

function commit(next: DemoState): void {
  state = next;
  persist();
  emit();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDemoState(): DemoState {
  return state;
}

export function useDemoStore(): DemoState {
  return useSyncExternalStore(subscribe, getDemoState, getDemoState);
}

export function getBusiness(slug: string): Business | undefined {
  return state.businesses.find((business) => business.slug === slug);
}

export function getBusinessBySlug(slug: string): Business | undefined {
  return getBusiness(slug);
}

export function getBusinessProducts(slug: string): Product[] {
  return state.products.filter((product) => product.businessSlug === slug);
}

export function getBusinessCategories(slug: string): Category[] {
  return state.categories
    .filter((category) => category.businessSlug === slug)
    .slice()
    .sort((a, b) => a.position - b.position);
}

export function getBusinessOrders(slug: string): Order[] {
  return state.orders
    .filter((order) => order.businessSlug === slug)
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getCart(slug: string) {
  return state.carts[slug] ?? [];
}

export const EMPTY_CHAT: ChatThread = {
  messages: [],
  memory: { stage: "idle", draft: null, lastOrderNumber: null },
};

export function getChat(slug: string): ChatThread {
  return state.chats[slug] ?? EMPTY_CHAT;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

// ── Sesión y cambio de negocio ──────────────────────────────────

export function enterPanel(businessSlug: string, role: StaffRole): void {
  commit({ ...state, session: { businessSlug, role } });
}

export function setSession(session: Session | null): void {
  commit({ ...state, session });
}

export function setRole(role: StaffRole): void {
  if (!state.session) return;
  commit({ ...state, session: { ...state.session, role } });
}

// ── Carrito público ─────────────────────────────────────────────

export function addToCart(slug: string, productId: string, quantity = 1): void {
  const product = state.products.find(
    (item) => item.id === productId && item.businessSlug === slug,
  );
  if (!product || !product.available || product.stock <= 0) return;

  const cart = state.carts[slug] ?? [];
  const existing = cart.find((line) => line.productId === productId);
  const max = product.trackStock ? product.stock : 99;
  const nextQuantity = Math.min(max, (existing?.quantity ?? 0) + quantity);
  if (nextQuantity <= 0) return;

  const nextCart = existing
    ? cart.map((line) => (line.productId === productId ? { ...line, quantity: nextQuantity } : line))
    : [...cart, { productId, quantity: nextQuantity }];

  commit({ ...state, carts: { ...state.carts, [slug]: nextCart } });
}

export function setCartQuantity(slug: string, productId: string, quantity: number): void {
  const product = state.products.find(
    (item) => item.id === productId && item.businessSlug === slug,
  );
  const cart = state.carts[slug] ?? [];
  if (!product) return;
  const max = product.trackStock ? product.stock : 99;
  const clamped = Math.max(0, Math.min(max, Math.floor(quantity)));
  const nextCart =
    clamped === 0
      ? cart.filter((line) => line.productId !== productId)
      : cart.map((line) => (line.productId === productId ? { ...line, quantity: clamped } : line));
  commit({ ...state, carts: { ...state.carts, [slug]: nextCart } });
}

export function removeFromCart(slug: string, productId: string): void {
  const cart = state.carts[slug] ?? [];
  commit({
    ...state,
    carts: { ...state.carts, [slug]: cart.filter((line) => line.productId !== productId) },
  });
}

export function clearCart(slug: string): void {
  commit({ ...state, carts: { ...state.carts, [slug]: [] } });
}

// ── Pedidos ─────────────────────────────────────────────────────

export function placeOrder(input: PlaceOrderInput): Order | null {
  const business = state.businesses.find((item) => item.slug === input.businessSlug);
  if (!business || input.items.length === 0) return null;

  const totals = resolveOrderTotals(business, state.products, state.orders, input);
  if (totals.items.length === 0) return null;

  const status = input.status ?? "pendiente";
  const applyStock = input.applyStock ?? status === "entregada";
  const number = nextOrderNumber(state.orders, business);
  const timestamp = nowIso();

  const order: Order = {
    id: makeId(`order-${business.slug}`),
    number,
    businessSlug: business.slug,
    channel: input.channel,
    status,
    deliveryType: input.deliveryType ?? "recoger",
    customerName: input.customerName?.trim() || "Cliente en mostrador",
    customerPhone: input.customerPhone?.trim() || "",
    ...(input.address?.trim() ? { address: input.address.trim() } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    items: totals.items,
    subtotalCents: totals.subtotalCents,
    deliveryFeeCents: totals.deliveryFeeCents,
    totalCents: totals.totalCents,
    createdAt: timestamp,
    estimatedMinutes: totals.estimatedMinutes,
    stockApplied: applyStock,
    ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
    ...(status === "entregada"
      ? { approvedAt: timestamp, readyAt: timestamp, completedAt: timestamp }
      : {}),
  };

  let products = state.products;
  if (applyStock) {
    products = state.products.map((product) => {
      const line = totals.items.find((item) => item.productId === product.id);
      if (!line || product.businessSlug !== business.slug) return product;
      return { ...product, stock: Math.max(0, product.stock - line.quantity) };
    });
  }

  commit({
    ...state,
    products,
    orders: [order, ...state.orders],
  });

  return order;
}

export function approveOrder(orderId: string): Order | null {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order || order.status !== "pendiente") return order ?? null;

  const timestamp = nowIso();
  let products = state.products;
  if (!order.stockApplied) {
    products = state.products.map((product) => {
      if (product.businessSlug !== order.businessSlug) return product;
      const line = order.items.find((item) => item.productId === product.id);
      if (!line) return product;
      return { ...product, stock: Math.max(0, product.stock - line.quantity) };
    });
  }

  const updated: Order = {
    ...order,
    status: "en_preparacion",
    approvedAt: timestamp,
    stockApplied: true,
  };

  commit({
    ...state,
    products,
    orders: state.orders.map((item) => (item.id === orderId ? updated : item)),
  });
  return updated;
}

export function advanceOrder(orderId: string): Order | null {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order) return null;
  const timestamp = nowIso();

  let updated: Order | null = null;
  if (order.status === "en_preparacion") {
    updated = { ...order, status: "lista", readyAt: timestamp };
  } else if (order.status === "lista") {
    updated = { ...order, status: "entregada", completedAt: timestamp };
  }
  if (!updated) return order;

  commit({
    ...state,
    orders: state.orders.map((item) => (item.id === orderId ? updated : item)),
  });
  return updated;
}

export function cancelOrder(orderId: string): Order | null {
  const order = state.orders.find((item) => item.id === orderId);
  if (!order || order.status === "cancelada" || order.status === "entregada") return order ?? null;

  const timestamp = nowIso();
  let products = state.products;
  if (order.stockApplied) {
    products = state.products.map((product) => {
      if (product.businessSlug !== order.businessSlug) return product;
      const line = order.items.find((item) => item.productId === product.id);
      if (!line) return product;
      return { ...product, stock: product.stock + line.quantity };
    });
  }

  const updated: Order = {
    ...order,
    status: "cancelada",
    cancelledAt: timestamp,
    stockApplied: false,
  };

  commit({
    ...state,
    products,
    orders: state.orders.map((item) => (item.id === orderId ? updated : item)),
  });
  return updated;
}

// ── Inventario y categorías ─────────────────────────────────────

export type ProductInput = Omit<Product, "id" | "businessSlug">;

export function createProduct(slug: string, input: ProductInput): Product {
  const product: Product = {
    ...input,
    id: makeId(`product-${slug}`),
    businessSlug: slug,
  };
  commit({ ...state, products: [...state.products, product] });
  return product;
}

export function updateProduct(
  slug: string,
  productId: string,
  patch: Partial<ProductInput>,
): void {
  commit({
    ...state,
    products: state.products.map((product) =>
      product.id === productId && product.businessSlug === slug
        ? { ...product, ...patch }
        : product,
    ),
  });
}

export function adjustStock(slug: string, productId: string, delta: number): void {
  commit({
    ...state,
    products: state.products.map((product) =>
      product.id === productId && product.businessSlug === slug
        ? { ...product, stock: Math.max(0, product.stock + delta) }
        : product,
    ),
  });
}

export function createCategory(
  slug: string,
  name: string,
  description = "",
): Category | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const existing = state.categories.filter((category) => category.businessSlug === slug);
  const position = existing.reduce((max, category) => Math.max(max, category.position), 0) + 1;
  const category: Category = {
    id: makeId(`category-${slug}`),
    businessSlug: slug,
    name: trimmed,
    description: description.trim(),
    position,
  };
  commit({ ...state, categories: [...state.categories, category] });
  return category;
}

export function renameCategory(slug: string, categoryId: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  commit({
    ...state,
    categories: state.categories.map((category) =>
      category.id === categoryId && category.businessSlug === slug
        ? { ...category, name: trimmed }
        : category,
    ),
  });
}

export function deleteCategory(slug: string, categoryId: string): boolean {
  const hasProducts = state.products.some(
    (product) => product.businessSlug === slug && product.categoryId === categoryId,
  );
  if (hasProducts) return false;
  commit({
    ...state,
    categories: state.categories.filter(
      (category) => !(category.id === categoryId && category.businessSlug === slug),
    ),
  });
  return true;
}

// ── Conversaciones ──────────────────────────────────────────────

export function appendChatMessage(
  slug: string,
  role: ChatMessage["role"],
  text: string,
): ChatMessage {
  const thread = getChat(slug);
  const message: ChatMessage = {
    id: makeId("message"),
    role,
    text,
    createdAt: nowIso(),
  };
  const nextThread: ChatThread = {
    ...thread,
    messages: [...thread.messages, message].slice(-120),
  };
  commit({ ...state, chats: { ...state.chats, [slug]: nextThread } });
  return message;
}

export function setChatMemory(slug: string, memory: ChatMemory): void {
  const thread = getChat(slug);
  commit({
    ...state,
    chats: { ...state.chats, [slug]: { ...thread, memory } },
  });
}

export function resetChat(slug: string): void {
  commit({
    ...state,
    chats: {
      ...state.chats,
      [slug]: {
        messages: [],
        memory: { stage: "idle", draft: null, lastOrderNumber: null },
      },
    },
  });
}

// ── Restablecer datos ───────────────────────────────────────────

export function resetDemo(): void {
  const fresh = createDemoState();
  const session = state.session;
  commit({ ...fresh, session: session ?? null });
}

// Sincroniza cambios entre pestañas del mismo navegador.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    const parsed = safeParse(event.newValue);
    if (parsed) {
      state = parsed;
      emit();
    }
  });
}
