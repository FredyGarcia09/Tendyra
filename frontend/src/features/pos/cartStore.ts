import { create } from "zustand";
import type { LocalProduct } from "@/lib/db";
import type { CartItem, PaymentMethod } from "./types";

interface PosCartState {
  items: CartItem[];
  customerName: string;
  customerPhone: string;
  orderNotes: string;
  paymentMethod: PaymentMethod;
  addProduct: (product: LocalProduct) => void;
  increment: (productId: string) => void;
  decrement: (productId: string) => void;
  removeItem: (productId: string) => void;
  setItemNotes: (productId: string, notes: string) => void;
  setCustomerName: (value: string) => void;
  setCustomerPhone: (value: string) => void;
  setOrderNotes: (value: string) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  clear: () => void;
}

export const usePosCart = create<PosCartState>((set) => ({
  items: [],
  customerName: "",
  customerPhone: "",
  orderNotes: "",
  paymentMethod: "cash",

  addProduct: (product) =>
    set((state) => {
      const existing = state.items.find((i) => i.product_id === product.id);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i,
          ),
        };
      }
      return {
        items: [
          ...state.items,
          {
            product_id: product.id,
            name: product.name,
            sku: product.sku,
            price_cents: product.price_cents,
            quantity: 1,
            notes: "",
            track_stock: product.track_stock,
            stock_qty: product.stock_qty,
          },
        ],
      };
    }),

  increment: (productId) =>
    set((state) => ({
      items: state.items.map((i) =>
        i.product_id === productId ? { ...i, quantity: i.quantity + 1 } : i,
      ),
    })),

  decrement: (productId) =>
    set((state) => ({
      items: state.items.flatMap((i) => {
        if (i.product_id !== productId) return [i];
        if (i.quantity <= 1) return [];
        return [{ ...i, quantity: i.quantity - 1 }];
      }),
    })),

  removeItem: (productId) =>
    set((state) => ({
      items: state.items.filter((i) => i.product_id !== productId),
    })),

  setItemNotes: (productId, notes) =>
    set((state) => ({
      items: state.items.map((i) => (i.product_id === productId ? { ...i, notes } : i)),
    })),

  setCustomerName: (customerName) => set({ customerName }),
  setCustomerPhone: (customerPhone) => set({ customerPhone }),
  setOrderNotes: (orderNotes) => set({ orderNotes }),
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),

  clear: () =>
    set({
      items: [],
      customerName: "",
      customerPhone: "",
      orderNotes: "",
      paymentMethod: "cash",
    }),
}));
