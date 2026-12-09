import { create } from "zustand";
import type { PublicProduct } from "./types";

export interface CartItem {
  product: PublicProduct;
  quantity: number;
}

interface CartStoreState {
  carts: Record<string, CartItem[]>;
  pendingKeys: Record<string, string | null>;
  addItem: (slug: string, product: PublicProduct) => void;
  setQuantity: (slug: string, productId: string, quantity: number) => void;
  removeItem: (slug: string, productId: string) => void;
  clearCart: (slug: string) => void;
  ensureIdempotencyKey: (slug: string) => string;
}

const EMPTY_ITEMS: CartItem[] = [];

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export const useCartStore = create<CartStoreState>((set, get) => ({
  carts: {},
  pendingKeys: {},
  addItem: (slug, product) => {
    set((state) => {
      const current = state.carts[slug] ?? EMPTY_ITEMS;
      const existing = current.find((item) => item.product.id === product.id);
      const next = existing
        ? current.map((item) =>
            item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item,
          )
        : [...current, { product, quantity: 1 }];
      return {
        carts: { ...state.carts, [slug]: next },
        pendingKeys: { ...state.pendingKeys, [slug]: null },
      };
    });
  },
  setQuantity: (slug, productId, quantity) => {
    const normalized = Math.floor(quantity);
    set((state) => {
      const current = state.carts[slug] ?? EMPTY_ITEMS;
      const next =
        normalized <= 0
          ? current.filter((item) => item.product.id !== productId)
          : current.map((item) =>
              item.product.id === productId ? { ...item, quantity: normalized } : item,
            );
      return {
        carts: { ...state.carts, [slug]: next },
        pendingKeys: { ...state.pendingKeys, [slug]: null },
      };
    });
  },
  removeItem: (slug, productId) => {
    set((state) => {
      const current = state.carts[slug] ?? EMPTY_ITEMS;
      return {
        carts: {
          ...state.carts,
          [slug]: current.filter((item) => item.product.id !== productId),
        },
        pendingKeys: { ...state.pendingKeys, [slug]: null },
      };
    });
  },
  clearCart: (slug) => {
    set((state) => ({
      carts: { ...state.carts, [slug]: [] },
      pendingKeys: { ...state.pendingKeys, [slug]: null },
    }));
  },
  ensureIdempotencyKey: (slug) => {
    const existing = get().pendingKeys[slug];
    if (existing) return existing;
    const created = makeUuid();
    set((state) => ({
      pendingKeys: { ...state.pendingKeys, [slug]: created },
    }));
    return created;
  },
}));

export function selectCartItems(carts: Record<string, CartItem[]>, slug: string): CartItem[] {
  return carts[slug] ?? EMPTY_ITEMS;
}

export function getCartCount(items: CartItem[]): number {
  return items.reduce((acc, item) => acc + item.quantity, 0);
}

/** Solo referencia visual en carrito; el total oficial lo fija el servidor al confirmar. */
export function getEstimatedSubtotalCents(items: CartItem[]): number {
  return items.reduce((acc, item) => acc + item.product.price_cents * item.quantity, 0);
}
