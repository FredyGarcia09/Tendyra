import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  FolderPlus,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Badge, Button, Card, Skeleton, toast } from "@/design/components/ui";
import { ApiError, api, type Paged } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { pullProducts } from "@/lib/sync";
import { CategoryDialog } from "./CategoryDialog";
import { ProductDrawer } from "./ProductDrawer";
import { StockAdjustmentDialog } from "./StockAdjustmentDialog";
import {
  readRichAttributes,
  type Category,
  type InventorySummary,
  type Product,
  type StockStateFilter,
} from "./types";

const PAGE_LIMIT = 25;

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [onlyActive, setOnlyActive] = useState<"all" | "true" | "false">("true");
  const [stockState, setStockState] = useState<StockStateFilter>("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryId, setNewCategoryId] = useState<string | null>(null);
  const [adjustingProductId, setAdjustingProductId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => api.get<{ data: Category[] }>("/categories", undefined, signal),
  });

  const summaryQuery = useQuery({
    queryKey: ["reports", "summary", "inventory"],
    queryFn: ({ signal }) => api.get<InventorySummary>("/reports/summary", undefined, signal),
    retry: false,
  });

  const categories = useMemo(() => categoriesQuery.data?.data ?? [], [categoriesQuery.data]);
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const productsQuery = useInfiniteQuery({
    queryKey: ["products", { q: debouncedQ, categoryId, onlyActive, stockState }],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.get<Paged<Product>>(
        "/products",
        {
          cursor: pageParam,
          limit: PAGE_LIMIT,
          q: debouncedQ || undefined,
          category_id: categoryId || undefined,
          active: onlyActive === "all" ? undefined : onlyActive === "true",
          stock_state: stockState || undefined,
        },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.page.has_more && lastPage.page.next_cursor ? lastPage.page.next_cursor : undefined,
  });

  const products = useMemo(
    () => productsQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [productsQuery.data],
  );

  const quickAdjustMutation = useMutation({
    mutationFn: ({ productId, delta }: { productId: string; delta: number }) =>
      api.post(`/products/${productId}/stock-adjustments`, {
        qty_delta: delta,
        reason: "adjustment",
      }),
    onMutate: ({ productId }) => {
      setAdjustingProductId(productId);
    },
    onSettled: () => {
      setAdjustingProductId(null);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["reports", "summary", "inventory"] }),
      ]);
      void pullProducts().catch(() => undefined);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          toast.error("El stock resultante no puede quedar negativo");
          return;
        }
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo ajustar el inventario");
      }
    },
  });

  const parentRef = useRef<HTMLDivElement>(null);
  const hasNext = Boolean(productsQuery.hasNextPage);
  const itemCount = hasNext ? products.length + 1 : products.length;

  const rowVirtualizer = useVirtualizer({
    count: itemCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 112,
    overscan: 6,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVirtualIndex = virtualItems[virtualItems.length - 1]?.index;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = productsQuery;

  useEffect(() => {
    if (
      lastVirtualIndex !== undefined &&
      lastVirtualIndex >= products.length - 1 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  }, [lastVirtualIndex, products.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const kpis = useMemo(() => {
    const activeCount = products.filter((p) => p.is_active).length;
    const computedLow = products.filter(
      (p) =>
        p.is_active &&
        p.track_stock &&
        p.stock_qty > 0 &&
        p.stock_qty <= p.low_stock_threshold,
    ).length;
    const computedOut = products.filter(
      (p) => p.is_active && p.track_stock && p.stock_qty <= 0,
    ).length;

    const summaryLow = summaryQuery.data?.low_stock_count;
    const summaryOut = summaryQuery.data?.out_of_stock_count;

    return {
      total: products.length,
      active: activeCount,
      low: typeof summaryLow === "number" ? summaryLow : computedLow,
      out: typeof summaryOut === "number" ? summaryOut : computedOut,
    };
  }, [products, summaryQuery.data]);

  function openNewProduct() {
    setEditingProduct(null);
    setNewCategoryId(null);
    setDrawerOpen(true);
  }

  function openEditProduct(product: Product) {
    setEditingProduct(product);
    setNewCategoryId(null);
    setDrawerOpen(true);
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Inventario</p>
          <h1 className="font-display text-3xl text-fg">Catálogo y existencias</h1>
          <p className="mt-1 text-xs text-muted">
            <span className="num">{products.length}</span>
            {hasNext ? "+" : ""} productos · <span className="num">{categories.length}</span>{" "}
            categorías
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setCategoryDialogOpen(true)}>
            <FolderPlus className="size-4" aria-hidden />
            Categorías
          </Button>
          <Button variant="primary" onClick={openNewProduct}>
            <PackagePlus className="size-4" aria-hidden />
            Nuevo producto
          </Button>
        </div>
      </header>

      {/* 4 KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Total</p>
          <p className="num mt-1.5 text-2xl font-semibold text-fg">
            {kpis.total}
            {hasNext ? "+" : ""}
          </p>
          <p className="text-xs text-muted">{categories.length} categorías</p>
        </Card>
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Activos</p>
          <p className="num mt-1.5 text-2xl font-semibold text-fg">
            {kpis.active}
            {hasNext ? "+" : ""}
          </p>
          <p className="text-xs text-muted">Visibles en catálogo y caja</p>
        </Card>
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Stock bajo</p>
          <p className="num mt-1.5 text-2xl font-semibold text-accent">{kpis.low}</p>
          <p className="text-xs text-muted">Requieren reposición</p>
        </Card>
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Agotados</p>
          <p className="num mt-1.5 text-2xl font-semibold text-fg">{kpis.out}</p>
          <p className="text-xs text-muted">Sin existencia disponible</p>
        </Card>
      </div>

      {/* Filtros */}
      <div className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_170px_160px]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar producto o SKU…"
            aria-label="Buscar en inventario"
            className="min-h-11 w-full rounded-md border border-line bg-surface-2 pr-3 pl-9 text-fg placeholder:text-muted/60 focus:border-accent"
          />
        </div>

        <select
          aria-label="Filtrar por categoría"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="min-h-11 rounded-md border border-line bg-surface-2 px-3 text-sm text-fg focus:border-accent"
        >
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por existencia"
          value={stockState}
          onChange={(e) => setStockState(e.target.value as StockStateFilter)}
          className="min-h-11 rounded-md border border-line bg-surface-2 px-3 text-sm text-fg focus:border-accent"
        >
          <option value="">Cualquier existencia</option>
          <option value="low">Stock bajo</option>
          <option value="out">Agotados</option>
          <option value="ok">Disponibles</option>
        </select>

        <select
          aria-label="Filtrar por estado"
          value={onlyActive}
          onChange={(e) => setOnlyActive(e.target.value as "all" | "true" | "false")}
          className="min-h-11 rounded-md border border-line bg-surface-2 px-3 text-sm text-fg focus:border-accent"
        >
          <option value="true">Solo activos</option>
          <option value="false">Inactivos</option>
          <option value="all">Todos</option>
        </select>
      </div>

      {/* Lista virtualizada */}
      {productsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : productsQuery.isError ? (
        <Card spotlight={false} className="space-y-3 border-accent-strong">
          <p className="text-sm text-accent">No se pudo cargar el inventario.</p>
          <Button variant="secondary" onClick={() => void productsQuery.refetch()}>
            Reintentar
          </Button>
        </Card>
      ) : products.length === 0 ? (
        <Card spotlight={false} className="py-12 text-center">
          <p className="text-sm text-muted">No se encontraron productos con estos criterios.</p>
        </Card>
      ) : (
        <div
          ref={parentRef}
          aria-label="Lista de productos"
          className="h-[65dvh] min-h-[380px] overflow-y-auto rounded-lg border border-line bg-surface p-2"
        >
          <div
            style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
            className="relative w-full"
          >
            {virtualItems.map((virtualRow) => {
              const isLoader = virtualRow.index >= products.length;
              const product = products[virtualRow.index];

              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                  className="absolute top-0 left-0 w-full pb-2"
                >
                  {isLoader || !product ? (
                    <div className="flex min-h-16 items-center justify-center rounded-md border border-dashed border-line text-xs text-muted">
                      {productsQuery.isFetchingNextPage ? "Cargando más productos…" : "Cargar más"}
                    </div>
                  ) : (
                    <ProductRow
                      product={product}
                      categoryName={
                        product.category_id ? categoryNameById.get(product.category_id) : undefined
                      }
                      adjusting={adjustingProductId === product.id}
                      onQuickAdjust={(delta) =>
                        quickAdjustMutation.mutate({ productId: product.id, delta })
                      }
                      onEdit={() => openEditProduct(product)}
                      onAdjustStock={() => setStockProduct(product)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ProductDrawer
        open={drawerOpen}
        product={editingProduct}
        categories={categories}
        onClose={() => setDrawerOpen(false)}
        onOpenNewCategory={() => setCategoryDialogOpen(true)}
        newlyCreatedCategoryId={newCategoryId}
      />

      <CategoryDialog
        open={categoryDialogOpen}
        categories={categories}
        onClose={() => setCategoryDialogOpen(false)}
        onCreated={(cat) => setNewCategoryId(cat.id)}
      />

      <StockAdjustmentDialog product={stockProduct} onClose={() => setStockProduct(null)} />
    </section>
  );
}

function ProductRow({
  product,
  categoryName,
  adjusting,
  onQuickAdjust,
  onEdit,
  onAdjustStock,
}: {
  product: Product;
  categoryName?: string;
  adjusting: boolean;
  onQuickAdjust: (delta: number) => void;
  onEdit: () => void;
  onAdjustStock: () => void;
}) {
  const out = product.track_stock && product.stock_qty <= 0;
  const lowStock =
    product.track_stock &&
    product.stock_qty > 0 &&
    product.stock_qty <= product.low_stock_threshold;
  const rich = readRichAttributes(product.attributes);

  return (
    <div className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-2 p-3.5 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted">{product.sku}</span>
          {categoryName ? <Badge tone="neutral">{categoryName}</Badge> : null}
          {rich.featured ? <Badge tone="accent">Recomendado</Badge> : null}
          {!product.is_active ? <Badge tone="neutral">Inactivo</Badge> : null}
          {out ? (
            <Badge tone="neutral">Agotado</Badge>
          ) : lowStock ? (
            <Badge tone="warning">
              <AlertTriangle className="size-3" aria-hidden />
              Stock bajo
            </Badge>
          ) : null}
        </div>
        <h3 className="truncate font-medium text-fg">{product.name}</h3>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          {rich.unitLabel ? <span className="font-mono text-[10px]">{rich.unitLabel}</span> : null}
          {rich.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded border border-line px-1.5 py-0.5 font-mono text-[9px]">
              {tag}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
        <div className="text-left sm:text-right">
          <p className="num text-base font-semibold text-fg">
            {formatMoney(product.price_cents)}
          </p>
          {!product.track_stock ? (
            <p className="font-mono text-xs text-muted">Sin control de stock</p>
          ) : null}
        </div>

        {product.track_stock ? (
          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              size="icon"
              className="size-11 min-h-11"
              aria-label={`Restar una existencia a ${product.name}`}
              disabled={adjusting || product.stock_qty <= 0}
              onClick={() => onQuickAdjust(-1)}
            >
              <Minus className="size-3.5" aria-hidden />
            </Button>
            <span className="num min-w-8 text-center text-sm font-semibold text-fg">
              {product.stock_qty}
            </span>
            <Button
              variant="secondary"
              size="icon"
              className="size-11 min-h-11"
              aria-label={`Sumar una existencia a ${product.name}`}
              disabled={adjusting}
              onClick={() => onQuickAdjust(1)}
            >
              <Plus className="size-3.5" aria-hidden />
            </Button>
          </div>
        ) : null}

        <div className="flex gap-1.5">
          {product.track_stock ? (
            <Button variant="secondary" size="md" onClick={onAdjustStock}>
              <SlidersHorizontal className="size-4" aria-hidden />
              Ajustar
            </Button>
          ) : null}
          <Button variant="ghost" size="icon" aria-label={`Editar ${product.name}`} onClick={onEdit}>
            <Pencil className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
