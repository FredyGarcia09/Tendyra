import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "./db";
import { enqueueOrder } from "./outbox";
import { backoffDelay, pullProducts, pushOutbox } from "./sync";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function prod(id: string, extra: Record<string, unknown> = {}) {
  return { id, sku: id, name: id, price_cents: 100, stock_qty: 1, updated_at: "2026-01-01T00:00:00Z", deleted_at: null, ...extra };
}

beforeEach(async () => {
  await Promise.all([db.products.clear(), db.outbox.clear(), db.meta.clear()]);
  vi.restoreAllMocks();
});

describe("pullProducts", () => {
  it("pagina, guarda cursor y elimina borrados lógicos", async () => {
    await db.products.put(prod("b") as never);
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ data: [prod("a")], page: { next_cursor: "c1", has_more: true, limit: 100 } }))
      .mockResolvedValueOnce(
        json({ data: [prod("b", { deleted_at: "2026-01-02T00:00:00Z" })], page: { next_cursor: "c2", has_more: false, limit: 100 } }),
      );
    await pullProducts();
    expect((await db.products.toArray()).map((p) => p.id)).toEqual(["a"]);
    expect((await db.meta.get("sync.products.cursor"))?.value).toBe("c2");
    expect(String(f.mock.calls[1]?.[0])).toContain("since=c1");
  });
});

describe("pushOutbox", () => {
  it("envía con Idempotency-Key y borra del outbox", async () => {
    const item = await enqueueOrder({ items: [{ product_id: "a", quantity: 1 }], offline: true });
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(json({ id: "o1" }, 201));
    const r = await pushOutbox();
    expect(r.sent).toBe(1);
    expect(await db.outbox.count()).toBe(0);
    const headers = (f.mock.calls[0]?.[1] as RequestInit).headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe(item.idempotencyKey);
  });

  it("5xx/red: reintenta con backoff y conserva el orden", async () => {
    await enqueueOrder({ items: [{ product_id: "a", quantity: 1 }] });
    await enqueueOrder({ items: [{ product_id: "b", quantity: 1 }] });
    const f = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("net"));
    const r = await pushOutbox(1000);
    expect(r.sent).toBe(0);
    expect(f).toHaveBeenCalledTimes(1);
    const items = await db.outbox.orderBy("createdAt").toArray();
    expect(items.every((i) => i.status === "pending")).toBe(true);
    expect(items[0]?.attempts).toBe(1);
    expect(items[0]?.nextAttemptAt).toBe(1000 + backoffDelay(1));
    // Aún en backoff: no vuelve a llamar.
    await pushOutbox(1001);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("4xx definitivo marca failed y continúa con el siguiente", async () => {
    await enqueueOrder({ items: [{ product_id: "a", quantity: 1 }] });
    await enqueueOrder({ items: [{ product_id: "b", quantity: 1 }] });
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ type: "x", title: "Stock insuficiente", status: 409 }, 409))
      .mockResolvedValueOnce(json({ id: "o2" }, 201));
    const r = await pushOutbox();
    expect(r).toEqual({ sent: 1, failed: 1 });
    const left = await db.outbox.toArray();
    expect(left).toHaveLength(1);
    expect(left[0]?.status).toBe("failed");
  });
});

describe("backoffDelay", () => {
  it("crece exponencialmente con tope", () => {
    expect(backoffDelay(1)).toBe(2000);
    expect(backoffDelay(3)).toBe(8000);
    expect(backoffDelay(30)).toBe(300000);
  });
});
