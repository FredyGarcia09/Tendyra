import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Search, ShoppingBag, Store, WifiOff, X } from "lucide-react";
import { motion } from "motion/react";
import { Link, useParams } from "react-router";
import { cn } from "@/design/cn";
import { fadeUp } from "@/design/motion";
import { Badge, Button, Skeleton } from "@/design/components/ui";
import { ConciergeWidget } from "@/features/concierge/ConciergeWidget";
import { ApiError, NetworkError, api, type Paged } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { OfflineBadge } from "@/pwa/OfflineBadge";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";
import { CartDrawer } from "./CartDrawer";
import { OrderTicketDialog } from "./OrderTicketDialog";
import { ProductCard } from "./ProductCard";
import {
  getCartCount,
  getEstimatedSubtotalCents,
  selectCartItems,
  useCartStore,
} from "./cartStore";
import type { PublicCategory, PublicOrder, PublicProduct, PublicStore } from "./types";

const PAGE_LIMIT = 20;

export default function CatalogPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  return <CatalogView key={slug} slug={slug} />;
}

function CatalogView({ slug }: { slug: string }) {
  const online = useOnlineStatus();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<PublicOrder | null>(null);

  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = window.setTimeout(() => setDebouncedQuery(trimmed), trimmed ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const storeQuery = useQuery({
    queryKey: ["public-store", slug],
    enabled: Boolean(slug),
    networkMode: "offlineFirst",
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status === 404) return false;
      if (error instanceof NetworkError) return false;
      return failureCount < 1;
    },
    queryFn: ({ signal }) => api.get<PublicStore>(`/public/stores/${encodeURIComponent(slug)}`, undefined, signal),
  });

  const categoriesQuery = useQuery({
    queryKey: ["public-categories", slug],
    enabled: Boolean(slug) && storeQuery.isSuccess,
    networkMode: "offlineFirst",
    queryFn: async ({ signal }) => {
      const res = await api.get<{ data: PublicCategory[] } | PublicCategory[]>(
        `/public/stores/${encodeURIComponent(slug)}/categories`,
        undefined,
        signal,
      );
      return Array.isArray(res) ? res : res.data;
    },
  });

  const productsQuery = useInfiniteQuery({
    queryKey: ["public-products", slug, selectedCategoryId, debouncedQuery],
    enabled: Boolean(slug) && storeQuery.isSuccess,
    networkMode: "offlineFirst",
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.get<Paged<PublicProduct>>(
        `/public/stores/${encodeURIComponent(slug)}/products`,
        {
          cursor: pageParam,
          limit: PAGE_LIMIT,
          q: debouncedQuery || undefined,
          category_id: selectedCategoryId || undefined,
        },
        signal,
      ),
    getNextPageParam: (lastPage) => (lastPage.page.has_more ? (lastPage.page.next_cursor ?? undefined) : undefined),
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = productsQuery;

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasNextPage || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const carts = useCartStore((s) => s.carts);
  const addItem = useCartStore((s) => s.addItem);
  const setQuantity = useCartStore((s) => s.setQuantity);

  const cartItems = selectCartItems(carts, slug);
  const cartCount = getCartCount(cartItems);
  const cartSubtotal = getEstimatedSubtotalCents(cartItems);

  const quantityById = new Map(cartItems.map((item) => [item.product.id, item.quantity]));

  const categories = useMemo(
    () => (categoriesQuery.data ?? []).filter((c) => c.is_active !== false).sort((a, b) => a.position - b.position),
    [categoriesQuery.data],
  );

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const products = productsQuery.data?.pages.flatMap((page) => page.data) ?? [];

  // Estado de carga inicial de la tienda
  if (storeQuery.isLoading) {
    return (
      <main className="min-h-dvh bg-bg px-4 py-12 text-fg sm:px-6">
        <div className="mx-auto max-w-6xl space-y-8">
          <div className="space-y-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-12 w-72 max-w-full" />
            <Skeleton className="h-px w-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        </div>
      </main>
    );
  }

  // Estado 404 elegante
  if (storeQuery.error instanceof ApiError && storeQuery.error.status === 404) {
    return (
      <main className="grid-lines flex min-h-dvh items-center justify-center bg-bg px-4 py-16 text-fg">
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="w-full max-w-md space-y-5 rounded-lg border border-line bg-surface p-8 text-center"
        >
          <p className="font-mono text-xs uppercase tracking-widest text-accent">404 · Señal no encontrada</p>
          <h1 className="font-display text-4xl text-fg">Tienda no disponible</h1>
          <div className="relative h-px w-full overflow-hidden bg-line">
            <span aria-hidden className="block h-full w-1/3 bg-accent" />
          </div>
          <p className="text-sm text-muted">
            No encontramos un catálogo activo para <span className="font-mono text-fg">/{slug}</span>. Verifica el
            enlace con el comercio.
          </p>
          <Link
            to="/"
            viewTransition
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface-2 px-5 text-sm font-medium text-fg transition-colors hover:border-accent"
          >
            Volver al inicio
          </Link>
        </motion.div>
      </main>
    );
  }

  // Estado offline amable cuando no hay datos cacheados
  if (storeQuery.isError && (!online || storeQuery.error instanceof NetworkError)) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-16 text-fg">
        <div className="w-full max-w-md space-y-5 rounded-lg border border-line bg-surface p-8 text-center">
          <div className="flex justify-center">
            <OfflineBadge />
          </div>
          <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-line bg-surface-2">
            <WifiOff className="size-5 text-accent" aria-hidden />
          </div>
          <h1 className="font-display text-3xl text-fg">Estás sin conexión</h1>
          <p className="text-sm text-muted">
            No pudimos cargar el catálogo de <span className="font-mono text-fg">{slug}</span> sin acceso a internet.
            Conéctate para explorar productos y enviar pedidos.
          </p>
          <Button type="button" onClick={() => void storeQuery.refetch()} className="w-full">
            Reintentar
          </Button>
        </div>
      </main>
    );
  }

  // Error genérico de carga de tienda
  if (storeQuery.isError || !storeQuery.data) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-16 text-fg">
        <div className="w-full max-w-md space-y-4 rounded-lg border border-line bg-surface p-8 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Error de carga</p>
          <h1 className="font-display text-3xl text-fg">No pudimos abrir esta tienda</h1>
          <p className="text-sm text-muted">Intenta nuevamente en unos segundos.</p>
          <Button type="button" onClick={() => void storeQuery.refetch()}>
            Reintentar
          </Button>
        </div>
      </main>
    );
  }

  const store = storeQuery.data;

  return (
    <div className="min-h-dvh bg-bg text-fg">
      {/* Barra superior fija */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Store className="size-4 shrink-0 text-accent" aria-hidden />
            <span className="truncate font-display text-xl text-fg">{store.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <OfflineBadge className="hidden sm:inline-flex" />
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCartOpen(true)}
              aria-label={`Abrir carrito (${cartCount} artículos)`}
              className="relative"
            >
              <ShoppingBag className="size-4 text-accent" aria-hidden />
              <span>Pedido</span>
              {cartCount > 0 ? (
                <span className="num rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-on-accent">
                  {cartCount}
                </span>
              ) : null}
            </Button>
          </div>
        </div>
      </header>

      {/* Banner amable si navega offline con catálogo cacheado */}
      {!online ? (
        <div
          role="status"
          className="border-b border-accent-strong/50 bg-surface-2 px-4 py-2.5 text-center text-xs text-fg"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="size-3.5 text-accent" aria-hidden />
            Estás sin conexión. Mostrando catálogo guardado; confirmar pedidos y Concierge requieren internet.
          </span>
        </div>
      ) : null}

      {/* Hero editorial Noir Signal */}
      <section className="grid-lines border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent" className="font-mono uppercase tracking-widest">
              {store.business_type}
            </Badge>
            <span className="font-mono text-xs text-muted">/{store.slug}</span>
          </div>

          <h1 className="font-display text-4xl leading-tight tracking-tight text-fg sm:text-6xl">
            {store.name}
          </h1>

          {/* Línea de señal roja */}
          <div className="relative h-px w-full overflow-hidden bg-line" aria-hidden>
            <span className="animate-signal block h-full w-1/3 bg-accent" />
          </div>

          <p className="max-w-xl text-sm text-muted">
            Explora el catálogo en vivo, arma tu pedido en segundos o consulta al Concierge para recomendaciones al
            instante.
          </p>
        </div>
      </section>

      {/* Controles de búsqueda y categorías */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 pb-28 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          {/* Búsqueda */}
          <div className="relative w-full md:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <label htmlFor="catalog-search" className="sr-only">
              Buscar productos
            </label>
            <input
              id="catalog-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar producto o SKU…"
              className="min-h-11 w-full rounded-md border border-line bg-surface pr-10 pl-9 text-sm text-fg placeholder:text-muted/70 transition-colors focus:border-accent"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                }}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-fg"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>

          {/* Pills de categoría */}
          <nav aria-label="Categorías" className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("")}
              aria-pressed={selectedCategoryId === ""}
              className={cn(
                "min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors",
                selectedCategoryId === ""
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface text-muted hover:border-muted hover:text-fg",
              )}
            >
              Todo
            </button>
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  aria-pressed={active}
                  className={cn(
                    "min-h-11 shrink-0 rounded-full border px-4 text-xs font-medium transition-colors",
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface text-muted hover:border-muted hover:text-fg",
                  )}
                >
                  {cat.name}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Grid de productos */}
        {productsQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} className="h-80" />
            ))}
          </div>
        ) : productsQuery.isError ? (
          <div className="rounded-lg border border-line bg-surface p-8 text-center">
            <p className="font-display text-2xl text-fg">No pudimos cargar los productos</p>
            <p className="mt-1 text-sm text-muted">Verifica tu conexión e intenta nuevamente.</p>
            <Button type="button" variant="secondary" onClick={() => void productsQuery.refetch()} className="mt-4">
              Reintentar
            </Button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center">
            <p className="font-display text-2xl text-fg">Sin resultados</p>
            <p className="mt-1 text-sm text-muted">
              No hay productos que coincidan con tu búsqueda o categoría actual.
            </p>
            {(debouncedQuery || selectedCategoryId) ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                  setSelectedCategoryId("");
                }}
                className="mt-4"
              >
                Ver todo el catálogo
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currency={store.currency}
                  categoryName={product.category_id ? categoryNameById.get(product.category_id) : undefined}
                  quantity={quantityById.get(product.id) ?? 0}
                  onAdd={() => addItem(slug, product)}
                  onQuantityChange={(nextQty) => setQuantity(slug, product.id, nextQty)}
                />
              ))}
            </div>

            <div ref={loadMoreRef} className="flex justify-center pt-4">
              {productsQuery.hasNextPage ? (
                <Button
                  type="button"
                  variant="secondary"
                  loading={productsQuery.isFetchingNextPage}
                  onClick={() => void productsQuery.fetchNextPage()}
                >
                  {productsQuery.isFetchingNextPage ? "Cargando más…" : "Cargar más productos"}
                </Button>
              ) : (
                <p className="font-mono text-xs uppercase tracking-widest text-muted">Fin del catálogo</p>
              )}
            </div>
          </>
        )}
      </main>

      {/* Barra rápida móvil de carrito cuando hay artículos (sin traslapar con Concierge a la derecha) */}
      {cartCount > 0 ? (
        <div className="fixed bottom-4 left-4 z-40 sm:hidden">
          <Button type="button" onClick={() => setCartOpen(true)} className="min-h-12 rounded-full px-4 shadow-lg">
            <ShoppingBag className="size-4" aria-hidden />
            <span className="num">{cartCount}</span>
            <span>· {formatMoney(cartSubtotal, store.currency)}</span>
          </Button>
        </div>
      ) : null}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        slug={slug}
        currency={store.currency}
        onOrderConfirmed={(order) => setConfirmedOrder(order)}
      />

      <OrderTicketDialog
        order={confirmedOrder}
        storeName={store.name}
        currency={store.currency}
        onClose={() => setConfirmedOrder(null)}
      />

      <ConciergeWidget slug={slug} storeName={store.name} />
    </div>
  );
}
