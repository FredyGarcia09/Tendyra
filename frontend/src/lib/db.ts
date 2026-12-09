import Dexie, { type EntityTable } from "dexie";

export interface LocalProduct {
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

export interface LocalCategory {
  id: string;
  name: string;
  slug: string;
  position: number;
  is_active: boolean;
}

export type OutboxStatus = "pending" | "failed";

export interface OutboxItem {
  id: string;
  /** Tipo de operación; el motor de sync lo mapea a un endpoint. */
  type: "order.create";
  payload: unknown;
  idempotencyKey: string;
  status: OutboxStatus;
  attempts: number;
  createdAt: number;
  /** Epoch ms del siguiente reintento permitido (backoff). */
  nextAttemptAt?: number;
  lastError?: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export class TendyraDB extends Dexie {
  products!: EntityTable<LocalProduct, "id">;
  categories!: EntityTable<LocalCategory, "id">;
  outbox!: EntityTable<OutboxItem, "id">;
  meta!: EntityTable<MetaEntry, "key">;

  constructor(name = "tendyra") {
    super(name);
    this.version(1).stores({
      products: "id, category_id, sku, name, is_active, updated_at",
      categories: "id, position",
      outbox: "id, status, createdAt",
      meta: "key",
    });
  }
}

export const db = new TendyraDB();
