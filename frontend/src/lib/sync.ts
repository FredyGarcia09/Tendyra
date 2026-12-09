import { ApiError, NetworkError, api, type PageInfo } from "./api";
import { db, type LocalProduct, type OutboxItem } from "./db";

const CURSOR_KEY = "sync.products.cursor";
const PULL_LIMIT = 100;
const MAX_BACKOFF_MS = 5 * 60_000;
const BASE_BACKOFF_MS = 2_000;
export const SYNC_INTERVAL_MS = 30_000;

interface SyncPage {
  data: LocalProduct[];
  page: PageInfo;
  server_time?: string;
}

export function backoffDelay(attempts: number): number {
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1));
}

/** Pull incremental por cursor; aplica upserts y borrados lógicos. Devuelve filas aplicadas. */
export async function pullProducts(): Promise<number> {
  let applied = 0;
  let cursor = ((await db.meta.get(CURSOR_KEY))?.value as string | undefined) ?? undefined;
  for (;;) {
    const res = await api.get<SyncPage>("/sync/products", { since: cursor, limit: PULL_LIMIT });
    await db.transaction("rw", db.products, db.meta, async () => {
      const dead = res.data.filter((p) => p.deleted_at).map((p) => p.id);
      const live = res.data.filter((p) => !p.deleted_at);
      if (dead.length) await db.products.bulkDelete(dead);
      if (live.length) await db.products.bulkPut(live);
      if (res.page.next_cursor) await db.meta.put({ key: CURSOR_KEY, value: res.page.next_cursor });
    });
    applied += res.data.length;
    if (!res.page.has_more || !res.page.next_cursor) break;
    cursor = res.page.next_cursor;
  }
  return applied;
}

async function sendItem(item: OutboxItem): Promise<void> {
  if (item.type === "order.create") {
    await api.post("/orders", item.payload, { headers: { "Idempotency-Key": item.idempotencyKey } });
    return;
  }
  throw new Error(`Tipo de outbox desconocido: ${String(item.type)}`);
}

/**
 * Procesa el outbox en orden FIFO. Se detiene ante error de red/5xx (para preservar el orden);
 * 4xx definitivo marca `failed` y continúa. 401 se trata como reintentable.
 */
export async function pushOutbox(now: number = Date.now()): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  const items = await db.outbox.where("status").equals("pending").sortBy("createdAt");
  for (const item of items) {
    if (item.nextAttemptAt && item.nextAttemptAt > now) break;
    try {
      await sendItem(item);
      await db.outbox.delete(item.id);
      sent++;
    } catch (e) {
      const attempts = item.attempts + 1;
      const permanent = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429 && e.status !== 408;
      if (permanent) {
        await db.outbox.update(item.id, { status: "failed", attempts, lastError: (e as ApiError).problem.title });
        failed++;
        continue;
      }
      const msg = e instanceof NetworkError ? "Sin conexión" : e instanceof ApiError ? e.problem.title : "Error";
      await db.outbox.update(item.id, { attempts, lastError: msg, nextAttemptAt: now + backoffDelay(attempts) });
      break;
    }
  }
  return { sent, failed };
}

let running: Promise<void> | null = null;

/** Un ciclo completo (push luego pull). Single-flight; nunca lanza. */
export function syncNow(): Promise<void> {
  running ??= (async () => {
    try {
      await pushOutbox();
      await pullProducts();
    } catch {
      /* se reintenta en el siguiente disparador */
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Registra disparadores: online, foco/visibilidad e intervalo de 30 s. Devuelve el desmontaje. */
export function startSync(): () => void {
  const trigger = () => {
    if (navigator.onLine) void syncNow();
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") trigger();
  };
  window.addEventListener("online", trigger);
  window.addEventListener("focus", trigger);
  document.addEventListener("visibilitychange", onVisible);
  const timer = window.setInterval(trigger, SYNC_INTERVAL_MS);
  trigger();
  return () => {
    window.removeEventListener("online", trigger);
    window.removeEventListener("focus", trigger);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(timer);
  };
}
