import { useMemo, useState } from "react";
import { useParams } from "react-router";
import {
  Banknote,
  Check,
  CreditCard,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  ArrowLeftRight,
} from "lucide-react";
import { Badge, Button, Card, Drawer, Input, Textarea, toast } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { placeOrder, useDemoStore } from "@/data/store";
import type { Order, PaymentMethod, Product } from "@/data/types";
import { PAYMENT_LABELS } from "@/data/types";
import { formatMoney } from "@/lib/money";
import { estimateWait } from "@/lib/orders";
import { StoreMark } from "@/features/shared/StoreMark";
import { PosTicketDialog } from "./PosTicketDialog";

interface CartLine {
  productId: string;
  quantity: number;
}

const PAYMENT_ICONS: Record<PaymentMethod, typeof Banknote> = {
  efectivo: Banknote,
  tarjeta: CreditCard,
  transferencia: ArrowLeftRight,
};

export default function PosPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const state = useDemoStore();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [ticket, setTicket] = useState<Order | null>(null);

  const business = state.businesses.find((item) => item.slug === slug);
  const products = useMemo(
    () =>
      state.products
        .filter((product) => product.businessSlug === slug)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.products, slug],
  );
  const categories = useMemo(
    () =>
      state.categories
        .filter((category) => category.businessSlug === slug)
        .slice()
        .sort((a, b) => a.position - b.position),
    [state.categories, slug],
  );
  const categoryName = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  if (!business) return null;

  const orders = state.orders.filter((order) => order.businessSlug === slug);
  const wait = estimateWait(business, orders);
  const query = search.trim().toLowerCase();
  const visibleProducts = products.filter((product) => {
    if (categoryId && product.categoryId !== categoryId) return false;
    if (!query) return true;
    return [product.name, product.description, ...product.tags, ...product.specs]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  const cartDetailed = cart.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId);
    return product ? [{ product, quantity: line.quantity }] : [];
  });
  const totalItemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotalCents = cartDetailed.reduce(
    (sum, line) => sum + line.product.priceCents * line.quantity,
    0,
  );

  function quantityInCart(productId: string): number {
    return cart.find((line) => line.productId === productId)?.quantity ?? 0;
  }

  function setQuantity(product: Product, next: number) {
    const max = product.trackStock ? product.stock : 99;
    const quantity = Math.max(0, Math.min(max, next));
    setCart((current) =>
      quantity === 0
        ? current.filter((line) => line.productId !== product.id)
        : current.some((line) => line.productId === product.id)
          ? current.map((line) =>
              line.productId === product.id ? { ...line, quantity } : line,
            )
          : [...current, { productId: product.id, quantity }],
    );
  }

  function addToTicket(product: Product) {
    if (!product.available || (product.trackStock && product.stock <= 0)) {
      toast.error(`${product.name} no tiene existencia disponible.`);
      return;
    }
    setQuantity(product, quantityInCart(product.id) + 1);
  }

  function resetSale() {
    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setNotes("");
    setPaymentMethod("efectivo");
  }

  function handleCheckout() {
    if (cart.length === 0) return;
    const order = placeOrder({
      businessSlug: slug,
      items: cart,
      channel: "mostrador",
      status: "entregada",
      deliveryType: "recoger",
      customerName: customerName.trim() || "Cliente en mostrador",
      customerPhone: customerPhone.trim(),
      notes: notes.trim() || undefined,
      paymentMethod,
      applyStock: true,
    });
    if (!order) {
      toast.error("No pudimos cerrar la venta. Revisa las existencias e intenta de nuevo.");
      return;
    }
    resetSale();
    setMobileCartOpen(false);
    setTicket(order);
    toast.success(`Venta #${order.number} cobrada. Inventario actualizado.`);
  }

  function renderCartPanel() {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
              Ticket actual
            </p>
            <h2 className="font-display text-2xl text-fg">
              <span className="num">{totalItemCount}</span> artículo
              {totalItemCount === 1 ? "" : "s"}
            </h2>
          </div>
          {cart.length > 0 ? (
            <Button
              variant="ghost"
              size="md"
              onClick={() => setCart([])}
              className="px-2.5 text-xs text-muted hover:text-fg"
            >
              Vaciar
            </Button>
          ) : null}
        </div>

        {cartDetailed.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-line px-4 py-10 text-center">
            <ShoppingBag className="mb-2 size-6 text-muted" aria-hidden />
            <p className="max-w-[14rem] text-sm text-muted">
              Toca un producto del catálogo para iniciar la venta.
            </p>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {cartDetailed.map(({ product, quantity }) => (
              <li key={product.id} className="rounded-md border border-line bg-surface-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg">{product.name}</p>
                    <p className="num text-[11px] text-muted">
                      {formatMoney(product.priceCents)} c/u
                    </p>
                  </div>
                  <span className="num text-sm font-semibold text-fg">
                    {formatMoney(product.priceCents * quantity)}
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={`Disminuir ${product.name}`}
                      onClick={() => setQuantity(product, quantity - 1)}
                      className="size-11 min-h-11"
                    >
                      <Minus className="size-3.5" aria-hidden />
                    </Button>
                    <span className="num min-w-8 text-center text-sm font-medium text-fg">
                      {quantity}
                    </span>
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={`Aumentar ${product.name}`}
                      onClick={() => addToTicket(product)}
                      className="size-11 min-h-11"
                    >
                      <Plus className="size-3.5" aria-hidden />
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${product.name}`}
                    onClick={() => setQuantity(product, 0)}
                    className="size-11 min-h-11 text-muted hover:text-accent"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3 border-t border-line pt-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Input
              label="Cliente (opcional)"
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="Nombre"
            />
            <Input
              label="Teléfono (opcional)"
              type="tel"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              placeholder="55 1234 5678"
            />
          </div>
          <Textarea
            label="Nota de la venta (opcional)"
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Para llevar, sin cebolla…"
          />

          <div>
            <p className="text-sm text-muted">Forma de pago</p>
            <div className="mt-1.5 grid grid-cols-3 gap-1" role="group" aria-label="Forma de pago">
              {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => {
                const Icon = PAYMENT_ICONS[method];
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    aria-pressed={paymentMethod === method}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-1.5 text-[11px] font-medium transition-colors",
                      paymentMethod === method
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line bg-surface-2 text-muted hover:text-fg",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    {PAYMENT_LABELS[method]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <span className="text-sm text-muted">Total</span>
            <span className="num text-2xl font-semibold text-fg">
              {formatMoney(subtotalCents)}
            </span>
          </div>

          <Button
            variant="primary"
            size="lg"
            disabled={cart.length === 0}
            onClick={handleCheckout}
            className="w-full"
          >
            <Check className="size-4" aria-hidden />
            Cobrar y cerrar venta
          </Button>
          <p className="text-center font-mono text-[9px] text-muted">
            El inventario se descuenta al cobrar.
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="mx-auto w-full min-w-0 max-w-7xl space-y-5 pb-36 lg:pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <StoreMark business={business} />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Caja POS</p>
            <h1 className="font-display text-3xl text-fg">Punto de venta</h1>
            <p className="mt-1 text-xs text-muted">
              {business.open ? "Abierto ahora" : "Cerrado"} · {wait.min}–{wait.max} min de espera ·{" "}
              {products.length} productos
            </p>
          </div>
        </div>
        <Badge tone="success" className="self-start">
          Cobro inmediato
        </Badge>
      </header>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <div className="relative min-w-0">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <label htmlFor="pos-search" className="sr-only">
              Buscar productos
            </label>
            <input
              id="pos-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por producto, ingrediente o detalle…"
              className="min-h-11 w-full rounded-md border border-line bg-surface pr-3 pl-9 text-fg placeholder:text-muted/60 focus:border-accent"
            />
          </div>

          <div className="scrollbar-none flex min-w-0 gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Categorías">
            <button
              type="button"
              role="tab"
              aria-selected={categoryId === ""}
              onClick={() => setCategoryId("")}
              className={cn(
                "min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors",
                categoryId === ""
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              Todas
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={categoryId === category.id}
                onClick={() => setCategoryId(category.id)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors",
                  categoryId === category.id
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-surface text-muted hover:text-fg",
                )}
              >
                {category.name}
              </button>
            ))}
          </div>

          {visibleProducts.length === 0 ? (
            <Card spotlight={false} className="py-14 text-center">
              <p className="text-sm text-muted">
                No encontramos productos con ese filtro. Prueba otra búsqueda.
              </p>
            </Card>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((product) => {
                const quantity = quantityInCart(product.id);
                const out = !product.available || (product.trackStock && product.stock <= 0);
                const low =
                  product.trackStock &&
                  product.stock > 0 &&
                  product.stock <= product.lowStockThreshold;
                return (
                  <Card
                    key={product.id}
                    className={cn(
                      "flex min-w-0 flex-col justify-between gap-3 p-4",
                      out ? "opacity-60" : undefined,
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                          {categoryName.get(product.categoryId) ?? "General"}
                        </span>
                        {quantity > 0 ? (
                          <Badge tone="accent">
                            <span className="num">{quantity}</span> en ticket
                          </Badge>
                        ) : out ? (
                          <Badge tone="neutral">Agotado</Badge>
                        ) : low ? (
                          <Badge tone="warning">
                            Quedan <span className="num">{product.stock}</span>
                          </Badge>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-semibold leading-snug text-fg">{product.name}</h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                        {product.description}
                      </p>
                      <p className="font-mono text-[10px] text-muted">{product.unitLabel}</p>
                    </div>

                    <div className="flex items-end justify-between gap-2 border-t border-line pt-3">
                      <div>
                        <p className="num text-lg font-semibold text-fg">
                          {formatMoney(product.priceCents)}
                        </p>
                        <p className="font-mono text-[10px] text-muted">
                          {product.trackStock ? `${product.stock} disponibles` : "Sin control de existencias"}
                        </p>
                      </div>
                      {quantity === 0 ? (
                        <Button
                          variant="secondary"
                          size="md"
                          disabled={out}
                          onClick={() => addToTicket(product)}
                          aria-label={`Agregar ${product.name}`}
                        >
                          <Plus className="size-4 text-accent" aria-hidden />
                          Agregar
                        </Button>
                      ) : (
                        <div className="flex items-center gap-1 rounded-md border border-accent-strong/70 bg-surface-2 p-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Disminuir ${product.name}`}
                            onClick={() => setQuantity(product, quantity - 1)}
                            className="size-11 min-h-11"
                          >
                            <Minus className="size-3.5" aria-hidden />
                          </Button>
                          <span className="num min-w-7 text-center text-sm font-semibold text-fg">
                            {quantity}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Aumentar ${product.name}`}
                            onClick={() => addToTicket(product)}
                            className="size-11 min-h-11"
                          >
                            <Plus className="size-3.5 text-accent" aria-hidden />
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <aside className="hidden min-w-0 rounded-lg border border-line bg-surface p-5 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
          {renderCartPanel()}
        </aside>
      </div>

      {totalItemCount > 0 ? (
        <div className="fixed inset-x-0 bottom-14 z-30 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-sm md:bottom-0 lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-muted">
                <span className="num">{totalItemCount}</span> artículo
                {totalItemCount === 1 ? "" : "s"}
              </p>
              <p className="num text-lg font-semibold text-fg">{formatMoney(subtotalCents)}</p>
            </div>
            <Button variant="primary" size="lg" onClick={() => setMobileCartOpen(true)}>
              <ShoppingBag className="size-4" aria-hidden />
              Ver ticket
            </Button>
          </div>
        </div>
      ) : null}

      <Drawer
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title="Ticket de venta"
        side="bottom"
      >
        {renderCartPanel()}
      </Drawer>

      <PosTicketDialog order={ticket} business={business} onClose={() => setTicket(null)} />
    </section>
  );
}
