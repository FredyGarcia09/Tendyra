import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import {
  Clock3,
  MapPin,
  MessageSquareText,
  ReceiptText,
  Search,
  ShoppingBag,
  Star,
  Store,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { Badge, buttonStyles, Button, Card } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { fadeUp } from "@/design/motion";
import { addToCart, setCartQuantity, useDemoStore } from "@/data/store";
import type { Order } from "@/data/types";
import { formatMoney } from "@/lib/money";
import { estimateWait } from "@/lib/orders";
import { StoreMark } from "@/features/shared/StoreMark";
import { ConciergeWidget } from "@/features/concierge/ConciergeWidget";
import { CartDrawer } from "./CartDrawer";
import { OrderConfirmationDialog } from "./OrderConfirmationDialog";
import { OrderLookupDialog } from "./OrderLookupDialog";
import { ProductCard } from "./ProductCard";

export default function CatalogPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  return <CatalogView key={slug} slug={slug} />;
}

function StoreNotAvailable() {
  return (
    <main className="grain grid-lines flex min-h-dvh items-center justify-center bg-bg px-4 py-16 text-fg">
      <Card className="w-full max-w-lg p-8 text-center" spotlight={false}>
        <p className="font-mono text-xs uppercase tracking-widest text-accent">
          Tienda no disponible
        </p>
        <h1 className="mt-3 font-display text-5xl leading-none text-fg">No encontramos esta tienda.</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm text-muted">
          Puede que el enlace haya cambiado o que la tienda ya no esté activa. Prueba con uno de
          nuestros negocios disponibles.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link to="/acceso" className={buttonStyles("primary", "md")}>
            <Store className="size-4" aria-hidden />
            Elegir un negocio
          </Link>
          <Link to="/" className={buttonStyles("secondary", "md")}>
            Volver al inicio
          </Link>
        </div>
        <p className="mt-4 text-xs text-muted">Revisa el enlace con el comercio.</p>
      </Card>
    </main>
  );
}

function CatalogView({ slug }: { slug: string }) {
  const state = useDemoStore();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [conciergeOpen, setConciergeOpen] = useState(
    () => searchParams.get("concierge") === "1",
  );
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const business = state.businesses.find((item) => item.slug === slug);
  const categories = useMemo(
    () =>
      state.categories
        .filter((category) => category.businessSlug === slug)
        .slice()
        .sort((a, b) => a.position - b.position),
    [state.categories, slug],
  );
  const products = useMemo(
    () =>
      state.products
        .filter((product) => product.businessSlug === slug)
        .slice()
        .sort((a, b) => {
          const aAvailable = a.available && (!a.trackStock || a.stock > 0) ? 1 : 0;
          const bAvailable = b.available && (!b.trackStock || b.stock > 0) ? 1 : 0;
          if (aAvailable !== bAvailable) return bAvailable - aAvailable;
          if (a.featured !== b.featured) return Number(b.featured) - Number(a.featured);
          return a.name.localeCompare(b.name);
        }),
    [state.products, slug],
  );
  const carts = state.carts;
  const cart = carts[slug] ?? [];
  const cartLines = cart.flatMap((line) => {
    const product = products.find((item) => item.id === line.productId);
    return product ? [{ product, quantity: line.quantity }] : [];
  });
  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const cartSubtotal = cartLines.reduce(
    (sum, line) => sum + line.product.priceCents * line.quantity,
    0,
  );

  if (!business) {
    return <StoreNotAvailable />;
  }

  const orders = state.orders.filter((order) => order.businessSlug === slug);
  const wait = estimateWait(business, orders);
  const categoryName = new Map(categories.map((category) => [category.id, category.name]));
  const quantityById = new Map(cartLines.map((line) => [line.product.id, line.quantity]));
  const query = search.trim().toLowerCase();
  const filteredProducts = products.filter((product) => {
    if (categoryId && product.categoryId !== categoryId) return false;
    if (!query) return true;
    return [product.name, product.description, ...product.ingredients, ...product.tags, ...product.specs]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  const collectionTitle = business.kind === "boutique" ? "La colección" : "El menú";
  const storeSlug = business.slug;

  function handleAdd(productId: string) {
    addToCart(storeSlug, productId);
  }

  function handleQuantity(productId: string, quantity: number) {
    setCartQuantity(storeSlug, productId, quantity);
  }

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to={`/s/${business.slug}`} className="flex min-w-0 items-center gap-2.5">
            <StoreMark business={business} size="sm" />
            <span className="truncate font-display text-xl text-fg">{business.name}</span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setLookupOpen(true)}
              aria-label="Consultar un pedido"
              className="px-2.5 sm:px-4"
            >
              <ReceiptText className="size-4 text-accent" aria-hidden />
              <span className="hidden sm:inline">Consultar pedido</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCartOpen(true)}
              aria-label={`Abrir tu pedido (${cartCount} artículos)`}
              className="relative"
            >
              <ShoppingBag className="size-4 text-accent" aria-hidden />
              <span className="hidden sm:inline">Tu pedido</span>
              {cartCount > 0 ? (
                <span className="num rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">
                  {cartCount}
                </span>
              ) : null}
            </Button>
          </div>
        </div>
      </header>

      <section className="grid-lines border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 sm:py-14 md:grid-cols-12 md:items-end">
          <motion.div
            initial="hidden"
            animate="show"
            variants={fadeUp}
            className="space-y-5 md:col-span-8"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent" className="font-mono uppercase tracking-widest">
                {business.businessType}
              </Badge>
              <Badge tone={business.open ? "success" : "neutral"}>
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    business.open ? "animate-pulse-soft bg-accent" : "bg-graphite-400",
                  )}
                  aria-hidden
                />
                {business.open ? "Abierto ahora" : "Cerrado"}
              </Badge>
            </div>

            <div className="space-y-3">
              <h1 className="balance font-display text-5xl leading-[0.95] tracking-tight text-fg sm:text-6xl">
                {business.name}
              </h1>
              <p className="max-w-2xl font-display text-2xl italic leading-snug text-accent sm:text-3xl">
                {business.tagline}
              </p>
              <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                {business.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Star className="size-3.5 text-accent" aria-hidden />
                <span className="num text-fg">{business.rating.toFixed(1)}</span>
                <span>· {business.reviewCount} reseñas</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5 text-accent" aria-hidden />
                {business.address}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="size-3.5 text-accent" aria-hidden />
                {business.hours}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <a href="#catalogo" className={buttonStyles("primary", "md")}>
                <ShoppingBag className="size-4" aria-hidden />
                Ver {business.kind === "boutique" ? "la colección" : "el menú"}
              </a>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConciergeOpen(true)}
              >
                <MessageSquareText className="size-4 text-accent" aria-hidden />
                Hablar con el Concierge
              </Button>
            </div>
          </motion.div>

          <div className="md:col-span-4">
            <Card spotlight={false} className="border-line bg-bg p-5">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
                  Hoy en la sucursal
                </p>
                <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
              </div>
              <div className="mt-4 space-y-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                    Tiempo estimado
                  </p>
                  <p className="num mt-1 text-3xl font-semibold text-fg">
                    {wait.min}–{wait.max}
                    <span className="ml-1 font-sans text-sm font-normal text-muted">min</span>
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    {wait.activeCount} pedido{wait.activeCount === 1 ? "" : "s"} activo
                    {wait.activeCount === 1 ? "" : "s"} en este momento.
                  </p>
                </div>
                <div className="space-y-2 border-t border-line pt-3 text-xs text-muted">
                  <p className="flex items-center justify-between gap-3">
                    <span>A domicilio</span>
                    <span className="num text-fg">
                      {business.deliveryEnabled
                        ? formatMoney(business.deliveryFeeCents)
                        : "No disponible"}
                    </span>
                  </p>
                  {business.freeDeliveryThresholdCents !== null ? (
                    <p className="flex items-center justify-between gap-3">
                      <span>Envío sin costo</span>
                      <span className="num text-fg">
                        desde {formatMoney(business.freeDeliveryThresholdCents)}
                      </span>
                    </p>
                  ) : null}
                  <p className="flex items-center justify-between gap-3">
                    <span>Pago</span>
                    <span className="text-fg">Al recibir o recoger</span>
                  </p>
                </div>
                <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                  Cada pedido se confirma desde la sucursal. Puedes seguir el estado aquí o
                  preguntarle al Concierge.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </section>

      <div className="signal-rule" aria-hidden>
        <span />
      </div>

      <main id="catalogo" className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-32 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
              {business.businessType}
            </p>
            <h2 className="font-display text-3xl text-fg sm:text-4xl">{collectionTitle}</h2>
            <p className="text-sm text-muted">{business.menuLead}</p>
          </div>

          <div className="relative w-full md:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <label htmlFor="catalog-search" className="sr-only">
              Buscar en {collectionTitle.toLowerCase()}
            </label>
            <input
              id="catalog-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre, ingrediente o detalle…"
              className="min-h-11 w-full rounded-md border border-line bg-surface pr-12 pl-9 text-sm text-fg placeholder:text-muted/70 transition-colors focus:border-accent"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-fg"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        <nav aria-label="Categorías" className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryId("")}
            aria-pressed={categoryId === ""}
            className={cn(
              "min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors",
              categoryId === ""
                ? "border-accent bg-accent text-on-accent"
                : "border-line bg-surface text-muted hover:border-graphite-400 hover:text-fg",
            )}
          >
            Todo
          </button>
          {categories.map((category) => {
            const active = categoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setCategoryId(category.id)}
                aria-pressed={active}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors",
                  active
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-surface text-muted hover:border-graphite-400 hover:text-fg",
                )}
              >
                {category.name}
              </button>
            );
          })}
        </nav>

        {filteredProducts.length === 0 ? (
          <Card spotlight={false} className="py-14 text-center">
            <p className="font-display text-3xl text-fg">Sin resultados</p>
            <p className="mt-1 text-sm text-muted">
              No encontramos productos con esa búsqueda o categoría.
            </p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setSearch("");
                setCategoryId("");
              }}
            >
              Ver todo
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryName={categoryName.get(product.categoryId)}
                quantity={quantityById.get(product.id) ?? 0}
                onAdd={() => handleAdd(product.id)}
                onQuantityChange={(quantity) => handleQuantity(product.id, quantity)}
              />
            ))}
          </div>
        )}

        <p className="pt-4 text-center font-mono text-[10px] uppercase tracking-widest text-muted">
          Fin del catálogo · {filteredProducts.length} productos
        </p>
      </main>

      <footer className="border-t border-line bg-surface py-10">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 md:grid-cols-3">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <StoreMark business={business} size="sm" />
              <p className="font-display text-2xl text-fg">{business.name}</p>
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-muted">{business.description}</p>
          </div>
          <div className="space-y-1.5 text-xs text-muted">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Visítanos</p>
            <p>{business.address}</p>
            <p>{business.hours}</p>
            <p className="font-mono">{business.phone}</p>
          </div>
          <div className="space-y-2 text-xs text-muted">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Atención</p>
            <button
              type="button"
              onClick={() => setConciergeOpen(true)}
              className="block text-left transition-colors hover:text-fg"
            >
              Hablar con el Concierge
            </button>
            <button
              type="button"
              onClick={() => setLookupOpen(true)}
              className="block text-left transition-colors hover:text-fg"
            >
              Estado de mi pedido
            </button>
            <p className="border-t border-line pt-2">Operado con Tendyra.</p>
          </div>
        </div>
      </footer>

      {cartCount > 0 ? (
        <div className="fixed bottom-4 left-4 z-40 sm:hidden">
          <Button
            type="button"
            onClick={() => setCartOpen(true)}
            className="min-h-12 rounded-full px-4 shadow-2xl"
          >
            <ShoppingBag className="size-4" aria-hidden />
            <span className="num">{cartCount}</span>
            <span>· {formatMoney(cartSubtotal)}</span>
          </Button>
        </div>
      ) : null}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        business={business}
        onOrderConfirmed={(order) => setConfirmedOrder(order)}
      />

      <OrderConfirmationDialog
        order={confirmedOrder}
        business={business}
        onClose={() => setConfirmedOrder(null)}
      />

      <OrderLookupDialog
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        business={business}
      />

      <ConciergeWidget
        business={business}
        open={conciergeOpen}
        onOpenChange={setConciergeOpen}
      />
    </div>
  );
}
