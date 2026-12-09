import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AlertTriangle, FolderPlus, PackagePlus, Pencil, Search, SlidersHorizontal } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/design/components/ui";
import { api, type Paged } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { CategoryDialog } from "./CategoryDialog";
import { ProductDrawer } from "./ProductDrawer";
import { StockAdjustmentDialog } from "./StockAdjustmentDialog";
import type { Category, Product } from "./types";

const PAGE_LIMIT = 25;

export default function InventoryPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [onlyActive, setOnlyActive] = useState<"all" | "true" | "false">("true");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [newCategoryId, setNewCategoryId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => api.get<{ data: Category[] }>("/categories", undefined, signal),
  });

  const categories = useMemo(() => categoriesQuery.data?.data ?? [], [categoriesQuery.data]);
  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const productsQuery = useInfiniteQuery({
    queryKey: ["products", { q: debouncedQ, categoryId, onlyActive }],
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

  const parentRef = useRef<HTMLDivElement>(null);
  const hasNext = Boolean(productsQuery.hasNextPage);
  const itemCount = hasNext ? products.length + 1 : products.length;

  const rowVirtualizer = useVirtualizer({
    count: itemCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 96,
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
    <section className="mx-auto max-w-6xl space-y-4 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Inventario</p>
          <h1 className="font-display text-3xl text-fg">Catálogo y existencias</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setCategoryDialogOpen(true)}>
            <FolderPlus className="size-4" aria-hidden />
            Categoría
          </Button>
          <Button variant="primary" onClick={openNewProduct}>
            <PackagePlus className="size-4" aria-hidden />
            Nuevo producto
          </Button>
        </div>
      </header>

      {/* Filtros */}
      <div className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[minmax(0,1fr)_220px_180px]">
        <div className="relative">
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
  onEdit,
  onAdjustStock,
}: {
  product: Product;
  categoryName?: string;
  onEdit: () => void;
  onAdjustStock: () => void;
}) {
  const lowStock = product.track_stock && product.stock_qty <= product.low_stock_threshold;

  return (
    <div className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-2 p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-muted">{product.sku}</span>
          {categoryName ? <Badge tone="neutral">{categoryName}</Badge> : null}
          {!product.is_active ? <Badge tone="neutral">Inactivo</Badge> : null}
          {lowStock ? (
            <Badge tone="accent">
              <AlertTriangle className="size-3" aria-hidden />
              Stock bajo
            </Badge>
          ) : null}
        </div>
        <h3 className="truncate font-medium text-fg">{product.name}</h3>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <div className="text-left sm:text-right">
          <p className="num text-base font-semibold text-fg">
            {formatMoney(product.price_cents)}
          </p>
          <p className="font-mono text-xs text-muted">
            {product.track_stock ? (
              <>
                Existencia: <span className="num text-fg">{product.stock_qty}</span>
              </>
            ) : (
              "Sin control de stock"
            )}
          </p>
        </div>

        <div className="flex gap-2">
          {product.track_stock ? (
            <Button variant="secondary" size="md" onClick={onAdjustStock}>
              <SlidersHorizontal className="size-4" aria-hidden />
              Ajustar stock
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
