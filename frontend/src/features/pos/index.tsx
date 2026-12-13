import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, Drawer, Input, toast } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { ApiError, NetworkError, api } from "@/lib/api";
import { db, type LocalCategory, type LocalProduct } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { enqueueOrder } from "@/lib/outbox";
import { syncNow } from "@/lib/sync";
import { usePosCart } from "./cartStore";
import { SyncStatusBar } from "./SyncStatusBar";
import { TicketModal } from "./TicketModal";
import {
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
  type PosOrderPayload,
  type ServerOrder,
  type TicketReceipt,
} from "./types";

const PAGE_SIZE = 12;

const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer"];

const PAYMENT_ICONS: Record<PaymentMethod, typeof Banknote> = {
  cash: Banknote,
  card: CreditCard,
  transfer: ArrowLeftRight,
};

function normalizePaymentMethod(value: string | null | undefined, fallback: PaymentMethod): PaymentMethod {
  if (value === "cash" || value === "card" || value === "transfer") return value;
  return fallback;
}

function readUnitLabel(attributes: Record<string, unknown> | undefined): string | null {
  const val = attributes?.unit_label;
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

function productSearchText(p: LocalProduct): string {
  const attrs = p.attributes ?? {};
  const extra: string[] = [];
  if (typeof attrs.unit_label === "string") extra.push(attrs.unit_label);
  if (Array.isArray(attrs.ingredients)) extra.push(attrs.ingredients.map(String).join(" "));
  if (Array.isArray(attrs.tags)) extra.push(attrs.tags.map(String).join(" "));
  return [p.name, p.sku, p.description ?? "", ...extra].join(" ").toLowerCase();
}

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);
  return online;
}

export default function PosPage() {
  const online = useOnlineStatus();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [page, setPage] = useState(0);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<TicketReceipt | null>(null);

  const items = usePosCart((s) => s.items);
  const customerName = usePosCart((s) => s.customerName);
  const customerPhone = usePosCart((s) => s.customerPhone);
  const orderNotes = usePosCart((s) => s.orderNotes);
  const paymentMethod = usePosCart((s) => s.paymentMethod);
  const addProduct = usePosCart((s) => s.addProduct);
  const increment = usePosCart((s) => s.increment);
  const decrement = usePosCart((s) => s.decrement);
  const removeItem = usePosCart((s) => s.removeItem);
  const setItemNotes = usePosCart((s) => s.setItemNotes);
  const setCustomerName = usePosCart((s) => s.setCustomerName);
  const setCustomerPhone = usePosCart((s) => s.setCustomerPhone);
  const setOrderNotes = usePosCart((s) => s.setOrderNotes);
  const setPaymentMethod = usePosCart((s) => s.setPaymentMethod);
  const clearCart = usePosCart((s) => s.clear);

  const refreshCategories = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await api.get<{ data: LocalCategory[] }>("/categories");
      await db.categories.bulkPut(res.data);
    } catch {
      /* offline-first: Dexie mantiene la caché local */
    }
  }, []);

  useEffect(() => {
    void refreshCategories();
    if (navigator.onLine) void syncNow();
  }, [refreshCategories]);

  const categories = useLiveQuery(
    () => db.categories.orderBy("position").filter((c) => c.is_active).toArray(),
    [],
    [],
  );

  const categoryNameById = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat.name])),
    [categories],
  );

  const queryTerm = search.trim().toLowerCase();

  const productPage = useLiveQuery(async () => {
    const all = await db.products
      .filter((p) => {
        if (!p.is_active || p.deleted_at) return false;
        if (categoryId && p.category_id !== categoryId) return false;
        if (!queryTerm) return true;
        return productSearchText(p).includes(queryTerm);
      })
      .sortBy("name");

    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const safePage = Math.min(page, totalPages - 1);
    const offset = safePage * PAGE_SIZE;
    return {
      rows: all.slice(offset, offset + PAGE_SIZE),
      total,
      totalPages,
      offset,
      safePage,
    };
  }, [categoryId, queryTerm, page], { rows: [], total: 0, totalPages: 1, offset: 0, safePage: 0 });

  const cartSummary = useMemo(() => {
    let count = 0;
    let totalCents = 0;
    for (const item of items) {
      count += item.quantity;
      totalCents += item.price_cents * item.quantity;
    }
    return { count, totalCents };
  }, [items]);

  function handleSearchChange(next: string) {
    setSearch(next);
    setPage(0);
  }

  function handleCategoryChange(next: string) {
    setCategoryId(next);
    setPage(0);
  }

  async function handleCheckout() {
    if (items.length === 0 || submitting) return;
    setSubmitting(true);
    const nowIso = new Date().toISOString();
    const chosenPayment = paymentMethod;

    const basePayload: PosOrderPayload = {
      items: items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        ...(item.notes.trim() ? { notes: item.notes.trim() } : {}),
      })),
      channel: "pos",
      payment_method: chosenPayment,
      initial_status: "completed",
      ...(customerName.trim() ? { customer_name: customerName.trim() } : {}),
      ...(customerPhone.trim() ? { customer_phone: customerPhone.trim() } : {}),
      ...(orderNotes.trim() ? { notes: orderNotes.trim() } : {}),
      placed_at: nowIso,
    };

    const snapshotItems = items.map((i) => ({
      product_id: i.product_id,
      name: i.name,
      quantity: i.quantity,
      unit_price_cents: i.price_cents,
      ...(i.notes.trim() ? { notes: i.notes.trim() } : {}),
    }));

    try {
      if (online && navigator.onLine) {
        try {
          const idempotencyKey = crypto.randomUUID();
          const onlinePayload: PosOrderPayload = { ...basePayload, offline: false };
          const created = await api.post<ServerOrder>("/orders", onlinePayload, {
            headers: { "Idempotency-Key": idempotencyKey },
          });
          clearCart();
          setMobileCartOpen(false);
          setReceipt({
            id: created.id,
            orderNumber: created.number,
            offline: false,
            placedAt: created.placed_at || nowIso,
            paymentMethod: normalizePaymentMethod(created.payment_method, chosenPayment),
            customerName: customerName.trim() || undefined,
            customerPhone: customerPhone.trim() || undefined,
            notes: orderNotes.trim() || undefined,
            totalCents: created.total_cents,
            items:
              created.items && created.items.length > 0
                ? created.items.map((it, i) => ({
                    product_id: it.product_id ?? snapshotItems[i]?.product_id ?? String(i),
                    name: it.product_name ?? it.name ?? snapshotItems[i]?.name ?? "Producto",
                    quantity: it.quantity,
                    unit_price_cents: it.unit_price_cents ?? snapshotItems[i]?.unit_price_cents ?? 0,
                    notes: it.notes,
                  }))
                : snapshotItems,
          });
          toast.success(`Orden #${created.number} cobrada`);
          void syncNow();
          return;
        } catch (err) {
          if (err instanceof ApiError) {
            toast.error(err.problem.detail ?? err.problem.title);
            return;
          }
          if (!(err instanceof NetworkError)) throw err;
        }
      }

      const offlinePayload: PosOrderPayload = { ...basePayload, offline: true };
      const queued = await enqueueOrder(offlinePayload);
      clearCart();
      setMobileCartOpen(false);
      setReceipt({
        id: queued.id,
        orderNumber: null,
        offline: true,
        placedAt: nowIso,
        paymentMethod: chosenPayment,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        notes: orderNotes.trim() || undefined,
        totalCents: cartSummary.totalCents,
        items: snapshotItems,
      });
      toast.info("Venta guardada en cola offline");
    } finally {
      setSubmitting(false);
    }
  }

  const cartPanel = (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Ticket actual</p>
          <h2 className="font-display text-2xl text-fg">
            <span className="num">{cartSummary.count}</span> artículo{cartSummary.count === 1 ? "" : "s"}
          </h2>
        </div>
        {items.length > 0 ? (
          <Button variant="ghost" size="md" onClick={clearCart} className="text-muted">
            Vaciar
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-line px-4 py-10 text-center">
          <ShoppingBag className="mb-2 size-6 text-muted" aria-hidden />
          <p className="text-sm text-muted">Toca un producto del catálogo para iniciar la venta.</p>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {items.map((item) => (
            <li key={item.product_id} className="rounded-md border border-line bg-surface-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-fg">{item.name}</p>
                  <p className="font-mono text-xs text-muted">
                    {formatMoney(item.price_cents)} c/u
                  </p>
                </div>
                <span className="num font-semibold text-fg">
                  {formatMoney(item.price_cents * item.quantity)}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={`Disminuir ${item.name}`}
                    onClick={() => decrement(item.product_id)}
                  >
                    <Minus className="size-4" aria-hidden />
                  </Button>
                  <span className="num min-w-8 text-center text-sm font-medium text-fg">
                    {item.quantity}
                  </span>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={`Aumentar ${item.name}`}
                    onClick={() => increment(item.product_id)}
                  >
                    <Plus className="size-4" aria-hidden />
                  </Button>
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar ${item.name}`}
                  onClick={() => removeItem(item.product_id)}
                >
                  <Trash2 className="size-4 text-muted" aria-hidden />
                </Button>
              </div>

              <input
                type="text"
                value={item.notes}
                onChange={(e) => setItemNotes(item.product_id, e.target.value)}
                placeholder="Nota del artículo (opcional)"
                aria-label={`Nota para ${item.name}`}
                className="mt-2 min-h-9 w-full rounded border border-line bg-surface px-2.5 text-xs text-fg placeholder:text-muted/60 focus:border-accent"
              />
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-3 border-t border-line pt-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input
            label="Cliente (opcional)"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Nombre"
          />
          <Input
            label="Teléfono (opcional)"
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="55 1234 5678"
          />
        </div>
        <Input
          label="Notas de la orden (opcional)"
          value={orderNotes}
          onChange={(e) => setOrderNotes(e.target.value)}
          placeholder="Sin cebolla, para llevar…"
        />

        <div>
          <p className="text-sm text-muted">Forma de pago</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1" role="group" aria-label="Forma de pago">
            {PAYMENT_METHODS.map((method) => {
              const Icon = PAYMENT_ICONS[method];
              const active = paymentMethod === method;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  aria-pressed={active}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface-2 text-muted hover:text-fg",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {PAYMENT_METHOD_LABELS[method]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <span className="text-sm text-muted">Total estimado</span>
          <span className="num text-2xl font-semibold text-fg">
            {formatMoney(cartSummary.totalCents)}
          </span>
        </div>

        <Button
          variant="primary"
          size="lg"
          loading={submitting}
          disabled={items.length === 0}
          onClick={handleCheckout}
          className="w-full"
        >
          {online ? "Cobrar" : "Cobrar (modo offline)"}
        </Button>
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-7xl space-y-4 pb-24 lg:pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Caja POS</p>
          <h1 className="font-display text-3xl text-fg">Punto de venta</h1>
        </div>
        <SyncStatusBar online={online} onSyncComplete={refreshCategories} />
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Catálogo local (Dexie) */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                type="search"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar por nombre, SKU o detalle…"
                aria-label="Buscar productos en POS"
                className="min-h-11 w-full rounded-md border border-line bg-surface pr-3 pl-9 text-fg placeholder:text-muted/60 focus:border-accent"
              />
            </div>
          </div>

          {/* Categorías */}
          <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Categorías">
            <button
              type="button"
              role="tab"
              aria-selected={categoryId === ""}
              onClick={() => handleCategoryChange("")}
              className={cn(
                "min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
                categoryId === ""
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              Todas
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={categoryId === cat.id}
                onClick={() => handleCategoryChange(cat.id)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
                  categoryId === cat.id
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-surface text-muted hover:text-fg",
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Grid de productos */}
          {productPage.total === 0 ? (
            <Card spotlight={false} className="py-12 text-center">
              <p className="text-sm text-muted">
                {queryTerm || categoryId
                  ? "Sin productos que coincidan con el filtro."
                  : "No hay productos locales en caché. Conéctate para sincronizar el catálogo."}
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {productPage.rows.map((product: LocalProduct) => {
                const inCart = items.find((i) => i.product_id === product.id)?.quantity ?? 0;
                const out = product.track_stock && product.stock_qty <= 0;
                const lowStock =
                  product.track_stock &&
                  product.stock_qty > 0 &&
                  product.stock_qty <= product.low_stock_threshold;
                const catLabel = product.category_id
                  ? categoryNameById.get(product.category_id)
                  : undefined;
                const unitLabel = readUnitLabel(product.attributes);
                return (
                  <Card
                    key={product.id}
                    className={cn(
                      "flex flex-col justify-between gap-3 p-4",
                      out ? "opacity-75" : undefined,
                    )}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-xs text-muted">
                          {catLabel ?? product.sku}
                        </span>
                        {inCart > 0 ? (
                          <Badge tone="accent">
                            <span className="num">{inCart}</span> en ticket
                          </Badge>
                        ) : out ? (
                          <Badge tone="neutral">Agotado</Badge>
                        ) : lowStock ? (
                          <Badge tone="warning">
                            Quedan <span className="num">{product.stock_qty}</span>
                          </Badge>
                        ) : null}
                      </div>
                      <h3 className="font-medium text-fg">{product.name}</h3>
                      {product.description ? (
                        <p className="line-clamp-2 text-xs text-muted">{product.description}</p>
                      ) : null}
                      {unitLabel ? (
                        <p className="font-mono text-[10px] text-muted">{unitLabel}</p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                      <div>
                        <p className="num text-lg font-semibold text-fg">
                          {formatMoney(product.price_cents)}
                        </p>
                        {product.track_stock ? (
                          <p className="font-mono text-xs text-muted">
                            Disp: <span className="num">{product.stock_qty}</span>
                          </p>
                        ) : (
                          <p className="font-mono text-xs text-muted">Sin control stock</p>
                        )}
                      </div>
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => addProduct(product)}
                        aria-label={`Agregar ${product.name}`}
                      >
                        <Plus className="size-4 text-accent" aria-hidden />
                        Agregar
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Paginación local offset/limit */}
          {productPage.total > PAGE_SIZE ? (
            <div className="flex items-center justify-between border-t border-line pt-3">
              <p className="font-mono text-xs text-muted">
                Mostrando <span className="num">{productPage.offset + 1}</span>–
                <span className="num">{productPage.offset + productPage.rows.length}</span> de{" "}
                <span className="num">{productPage.total}</span>
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={productPage.safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  disabled={productPage.safePage + 1 >= productPage.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Carrito escritorio */}
        <aside className="hidden rounded-lg border border-line bg-surface p-5 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
          {cartPanel}
        </aside>
      </div>

      {/* Barra inferior móvil para carrito */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-xs lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted">
              <span className="num">{cartSummary.count}</span> artículo{cartSummary.count === 1 ? "" : "s"}
            </p>
            <p className="num text-lg font-semibold text-fg">
              {formatMoney(cartSummary.totalCents)}
            </p>
          </div>
          <Button variant="primary" size="lg" onClick={() => setMobileCartOpen(true)}>
            <ShoppingBag className="size-4" aria-hidden />
            Ver ticket
          </Button>
        </div>
      </div>

      <Drawer
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title="Ticket de venta"
        side="bottom"
      >
        {cartPanel}
      </Drawer>

      <TicketModal receipt={receipt} onClose={() => setReceipt(null)} />
    </section>
  );
}
