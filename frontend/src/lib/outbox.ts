import { db, type OutboxItem } from "./db";

export interface OrderPayload {
  items: { product_id: string; quantity: number; notes?: string }[];
  customer_name?: string;
  customer_phone?: string;
  notes?: string;
  offline?: boolean;
  placed_at?: string;
}

/** Encola una orden para enviar al servidor. La idempotencyKey se fija aquí y nunca cambia. */
export async function enqueueOrder(payload: OrderPayload): Promise<OutboxItem> {
  const item: OutboxItem = {
    id: crypto.randomUUID(),
    type: "order.create",
    payload,
    idempotencyKey: crypto.randomUUID(),
    status: "pending",
    attempts: 0,
    createdAt: Date.now(),
  };
  await db.outbox.add(item);
  return item;
}

export function pendingCount(): Promise<number> {
  return db.outbox.where("status").equals("pending").count();
}

export function failedItems(): Promise<OutboxItem[]> {
  return db.outbox.where("status").equals("failed").toArray();
}

/** Reintento manual de una operación fallida. */
export async function retryFailed(id: string): Promise<void> {
  await db.outbox.update(id, { status: "pending", attempts: 0, nextAttemptAt: undefined, lastError: undefined });
}

export async function discardItem(id: string): Promise<void> {
  await db.outbox.delete(id);
}
