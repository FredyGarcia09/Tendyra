import { useMemo, useState } from "react";
import { useParams } from "react-router";
import {
  AlertTriangle,
  FolderPlus,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { Badge, Button, Card, toast } from "@/design/components/ui";
import { adjustStock, useDemoStore } from "@/data/store";
import type { Product } from "@/data/types";
import { formatMoney } from "@/lib/money";
import { CategoryDialog } from "./CategoryDialog";
import { ProductDialog } from "./ProductDialog";

type StatusFilter = "todos" | "disponibles" | "bajas" | "agotados" | "pausados";

export default function InventoryPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const state = useDemoStore();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<StatusFilter>("todos");
  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);

  const business = state.businesses.find((item) => item.slug === slug);
  const role = state.session?.businessSlug === slug ? state.session.role : "propietario";
  const canManage = role !== "cajero";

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
  const products = useMemo(
    () =>
      state.products
        .filter((product) => product.businessSlug === slug)
        .slice()
        .sort((a, b) => {
          const aCategory = categories.find((category) => category.id === a.categoryId)?.position ?? 99;
          const bCategory = categories.find((category) => category.id === b.categoryId)?.position ?? 99;
          return aCategory - bCategory || a.name.localeCompare(b.name);
        }),
    [state.products, slug, categories],
  );

  if (!business) return null;

  const query = search.trim().toLowerCase();
  const filtered = products.filter((product) => {
    if (categoryId && product.categoryId !== categoryId) return false;
    if (query) {
      const haystack = [product.name, product.description, ...product.tags, ...product.specs]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    const out = product.trackStock && product.stock <= 0;
    const low =
      product.available &&
      product.trackStock &&
      product.stock > 0 &&
      product.stock <= product.lowStockThreshold;
    if (status === "disponibles" && (!product.available || out)) return false;
    if (status === "bajas" && !low) return false;
    if (status === "agotados" && !out) return false;
    if (status === "pausados" && product.available) return false;
    return true;
  });

  const lowStock = products.filter(
    (product) =>
      product.available &&
      product.trackStock &&
      product.stock > 0 &&
      product.stock <= product.lowStockThreshold,
  ).length;
  const outOfStock = products.filter(
    (product) => product.available && product.trackStock && product.stock <= 0,
  ).length;
  const paused = products.filter((product) => !product.available).length;

  function openNew() {
    setEditingProduct(null);
    setProductDialogOpen(true);
  }

  function openEdit(product: Product) {
    setEditingProduct(product);
    setProductDialogOpen(true);
  }

  function handleQuickStock(product: Product, delta: number) {
    if (!canManage) {
      toast.error("Tu rol de caja puede consultar existencias, pero no modificarlas.");
      return;
    }
    adjustStock(slug, product.id, delta);
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Inventario</p>
          <h1 className="font-display text-3xl text-fg">Catálogo y existencias</h1>
          <p className="mt-1 text-xs text-muted">
            {business.shortName} · {products.length} productos en {categories.length} categorías
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => setCategoryDialogOpen(true)}
            disabled={!canManage}
          >
            <FolderPlus className="size-4" aria-hidden />
            Categorías
          </Button>
          <Button onClick={openNew} disabled={!canManage}>
            <PackagePlus className="size-4" aria-hidden />
            Nuevo producto
          </Button>
        </div>
      </header>

      {!canManage ? (
        <div className="rounded-md border border-line bg-surface-2 px-4 py-3 text-xs leading-relaxed text-muted">
          Con el rol de caja puedes consultar existencias y precios. La edición del catálogo está
          reservada para propietario y encargado.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Productos</p>
          <p className="num mt-1.5 text-2xl font-semibold text-fg">{products.length}</p>
          <p className="text-xs text-muted">{categories.length} categorías</p>
        </Card>
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Existencia baja</p>
          <p className="num mt-1.5 text-2xl font-semibold text-accent">{lowStock}</p>
          <p className="text-xs text-muted">Requieren reposición</p>
        </Card>
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Agotados</p>
          <p className="num mt-1.5 text-2xl font-semibold text-fg">{outOfStock}</p>
          <p className="text-xs text-muted">Sin existencia por hoy</p>
        </Card>
        <Card spotlight={false} className="p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Pausados</p>
          <p className="num mt-1.5 text-2xl font-semibold text-fg">{paused}</p>
          <p className="text-xs text-muted">Ocultos en el catálogo</p>
        </Card>
      </div>

      <div className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:grid-cols-[minmax(0,1fr)_220px_200px]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <label htmlFor="inventory-search" className="sr-only">
            Buscar en inventario
          </label>
          <input
            id="inventory-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar producto o ingrediente…"
            className="min-h-11 w-full rounded-md border border-line bg-surface-2 pr-3 pl-9 text-sm text-fg placeholder:text-muted/60 focus:border-accent"
          />
        </div>
        <div>
          <label htmlFor="inventory-category" className="sr-only">
            Filtrar por categoría
          </label>
          <select
            id="inventory-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className="min-h-11 w-full rounded-md border border-line bg-surface-2 px-3 text-sm text-fg focus:border-accent"
          >
            <option value="">Todas las categorías</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inventory-status" className="sr-only">
            Filtrar por estado
          </label>
          <select
            id="inventory-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            className="min-h-11 w-full rounded-md border border-line bg-surface-2 px-3 text-sm text-fg focus:border-accent"
          >
            <option value="todos">Todos los estados</option>
            <option value="disponibles">Disponibles</option>
            <option value="bajas">Existencia baja</option>
            <option value="agotados">Agotados</option>
            <option value="pausados">Pausados</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card spotlight={false} className="py-14 text-center">
          <p className="text-sm text-muted">
            No encontramos productos con estos filtros. Prueba otra búsqueda o crea uno nuevo.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
              {filtered.length} productos
            </p>
            <p className="text-[11px] text-muted">Edita precios, existencias y disponibilidad.</p>
          </div>

          {filtered.map((product) => {
            const category = categoryName.get(product.categoryId) ?? "Sin categoría";
            const out = product.trackStock && product.stock <= 0;
            const low =
              product.available &&
              product.trackStock &&
              product.stock > 0 &&
              product.stock <= product.lowStockThreshold;
            return (
              <div
                key={product.id}
                className="rounded-lg border border-line bg-surface p-4 transition-colors hover:border-graphite-500"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-fg">{product.name}</h2>
                      {product.featured ? <Badge tone="accent">Recomendado</Badge> : null}
                      {!product.available ? <Badge tone="neutral">Pausado</Badge> : null}
                      {low ? (
                        <Badge tone="warning">
                          <AlertTriangle className="size-3" aria-hidden />
                          Existencia baja
                        </Badge>
                      ) : null}
                      {out ? <Badge tone="neutral">Agotado</Badge> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span>{category}</span>
                      <span className="font-mono text-[10px]">{product.unitLabel}</span>
                      {product.tags.slice(0, 3).map((tag) => (
                        <span key={tag} className="rounded border border-line px-1.5 py-0.5 font-mono text-[9px]">
                          {tag}
                        </span>
                      ))}
                    </div>
                    {product.description ? (
                      <p className="line-clamp-1 text-xs text-muted">{product.description}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                    <div className="min-w-24">
                      <p className="font-mono text-[9px] uppercase tracking-wider text-muted">
                        Precio
                      </p>
                      <p className="num text-lg font-semibold text-fg">
                        {formatMoney(product.priceCents)}
                      </p>
                    </div>

                    <div className="min-w-32">
                      <p className="font-mono text-[9px] uppercase tracking-wider text-muted">
                        Existencia
                      </p>
                      {product.trackStock ? (
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="icon"
                            className="size-11 min-h-11"
                            aria-label={`Restar una existencia a ${product.name}`}
                            disabled={!canManage || product.stock <= 0}
                            onClick={() => handleQuickStock(product, -1)}
                          >
                            <Minus className="size-3" aria-hidden />
                          </Button>
                          <span className="num min-w-8 text-center text-sm font-semibold text-fg">
                            {product.stock}
                          </span>
                          <Button
                            variant="secondary"
                            size="icon"
                            className="size-11 min-h-11"
                            aria-label={`Sumar una existencia a ${product.name}`}
                            disabled={!canManage}
                            onClick={() => handleQuickStock(product, 1)}
                          >
                            <Plus className="size-3" aria-hidden />
                          </Button>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-muted">Sin control</p>
                      )}
                    </div>

                    {canManage ? (
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => openEdit(product)}
                        className="shrink-0"
                      >
                        <Pencil className="size-4 text-accent" aria-hidden />
                        Editar
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ProductDialog
        open={productDialogOpen}
        businessSlug={slug}
        product={editingProduct}
        categories={categories}
        defaultCategoryId={categoryId || undefined}
        onClose={() => setProductDialogOpen(false)}
      />

      <CategoryDialog
        open={categoryDialogOpen}
        businessSlug={slug}
        categories={categories}
        products={products}
        onClose={() => setCategoryDialogOpen(false)}
      />
    </section>
  );
}
