import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button, Dialog, Drawer, Input, toast } from "@/design/components/ui";
import { ApiError, api } from "@/lib/api";
import { parseMoneyToCents } from "@/lib/money";
import { pullProducts } from "@/lib/sync";
import { productFormSchema, type ProductFormValues } from "./schemas";
import type { Category, Product, ProductPayload } from "./types";

interface AttrRow {
  key: string;
  value: string;
}

export interface ProductDrawerProps {
  open: boolean;
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onOpenNewCategory: () => void;
  newlyCreatedCategoryId?: string | null;
}

function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2);
}

function attrsToRows(attrs: Record<string, unknown> | undefined): AttrRow[] {
  if (!attrs) return [];
  return Object.entries(attrs).map(([key, val]) => ({
    key,
    value: typeof val === "string" ? val : JSON.stringify(val),
  }));
}

export function ProductDrawer({
  open,
  product,
  categories,
  onClose,
  onOpenNewCategory,
  newlyCreatedCategoryId,
}: ProductDrawerProps) {
  const isEdit = Boolean(product);
  const formKey = `${product?.id ?? "new"}-${open ? "open" : "closed"}`;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? "Editar producto" : "Nuevo producto"}
      side="right"
    >
      <ProductForm
        key={formKey}
        open={open}
        product={product}
        categories={categories}
        onClose={onClose}
        onOpenNewCategory={onOpenNewCategory}
        newlyCreatedCategoryId={newlyCreatedCategoryId}
      />
    </Drawer>
  );
}

function ProductForm({
  open,
  product,
  categories,
  onClose,
  onOpenNewCategory,
  newlyCreatedCategoryId,
}: ProductDrawerProps) {
  const queryClient = useQueryClient();
  const [attrRows, setAttrRows] = useState<AttrRow[]>(() => attrsToRows(product?.attributes));
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isEdit = Boolean(product);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: product
      ? {
          sku: product.sku,
          name: product.name,
          category_id: product.category_id ?? "",
          description: product.description ?? "",
          price: centsToInput(product.price_cents),
          cost: centsToInput(product.cost_cents),
          track_stock: product.track_stock,
          low_stock_threshold: String(product.low_stock_threshold),
          is_active: product.is_active,
        }
      : {
          sku: "",
          name: "",
          category_id: "",
          description: "",
          price: "",
          cost: "",
          track_stock: true,
          low_stock_threshold: "5",
          is_active: true,
        },
  });

  useEffect(() => {
    if (open && newlyCreatedCategoryId) {
      setValue("category_id", newlyCreatedCategoryId);
    }
  }, [open, newlyCreatedCategoryId, setValue]);

  const saveMutation = useMutation({
    mutationFn: (values: ProductFormValues) => {
      const priceCents = parseMoneyToCents(values.price);
      if (priceCents === null) throw new Error("Precio inválido");
      const costCents = values.cost.trim() ? parseMoneyToCents(values.cost) : null;
      const attributes: Record<string, unknown> = {};
      for (const row of attrRows) {
        const k = row.key.trim();
        if (k) attributes[k] = row.value.trim();
      }
      const payload: ProductPayload = {
        sku: values.sku.trim(),
        name: values.name.trim(),
        category_id: values.category_id || null,
        description: values.description.trim() || null,
        price_cents: priceCents,
        cost_cents: costCents,
        track_stock: values.track_stock,
        low_stock_threshold: Number(values.low_stock_threshold),
        is_active: values.is_active,
        attributes,
      };
      if (product) {
        return api.patch<Product>(`/products/${product.id}`, payload);
      }
      return api.post<Product>("/products", payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      void pullProducts().catch(() => undefined);
      toast.success(isEdit ? "Producto actualizado" : "Producto creado");
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo guardar el producto");
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!product) throw new Error("Producto requerido");
      return api.del(`/products/${product.id}`);
    },
    onSuccess: async () => {
      setConfirmDeleteOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      void pullProducts().catch(() => undefined);
      toast.success("Producto archivado");
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo archivar el producto");
      }
    },
  });

  return (
    <>
      <form onSubmit={handleSubmit((vals) => saveMutation.mutate(vals))} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="SKU"
            placeholder="CAF-ESP-01"
            error={errors.sku?.message}
            {...register("sku")}
          />
          <Input
            label="Precio (MXN)"
            inputMode="decimal"
            placeholder="55.00"
            error={errors.price?.message}
            {...register("price")}
          />
        </div>

        <Input
          label="Nombre"
          placeholder="Espresso doble"
          error={errors.name?.message}
          {...register("name")}
        />

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="product-category" className="text-sm text-muted">
              Categoría
            </label>
            <button
              type="button"
              onClick={onOpenNewCategory}
              className="text-xs font-medium text-accent hover:underline"
            >
              + Nueva categoría
            </button>
          </div>
          <select
            id="product-category"
            className="min-h-11 rounded-md border border-line bg-surface px-3 text-fg focus:border-accent"
            {...register("category_id")}
          >
            <option value="">Sin categoría</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="product-desc" className="text-sm text-muted">
            Descripción (opcional)
          </label>
          <textarea
            id="product-desc"
            rows={2}
            placeholder="Notas del producto…"
            className="rounded-md border border-line bg-surface p-3 text-sm text-fg placeholder:text-muted/60 focus:border-accent"
            {...register("description")}
          />
          {errors.description?.message ? (
            <p className="text-xs text-accent">{errors.description.message}</p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Costo (MXN, opcional)"
            inputMode="decimal"
            placeholder="18.00"
            error={errors.cost?.message}
            {...register("cost")}
          />
          <Input
            label="Alerta stock bajo"
            type="number"
            inputMode="numeric"
            error={errors.low_stock_threshold?.message}
            {...register("low_stock_threshold")}
          />
        </div>

        <div className="flex flex-wrap gap-4 rounded-md border border-line bg-surface-2 p-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg">
            <input type="checkbox" className="size-4 accent-accent" {...register("track_stock")} />
            Controlar existencia
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg">
            <input type="checkbox" className="size-4 accent-accent" {...register("is_active")} />
            Producto activo
          </label>
        </div>

        {/* Atributos JSONB libres */}
        <div className="space-y-2 rounded-md border border-line p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-fg">Atributos (talla, color, extras)</span>
            <Button
              variant="ghost"
              size="md"
              onClick={() => setAttrRows((rows) => [...rows, { key: "", value: "" }])}
            >
              <Plus className="size-4" aria-hidden />
              Agregar
            </Button>
          </div>
          {attrRows.length === 0 ? (
            <p className="text-xs text-muted">Sin atributos personalizados.</p>
          ) : (
            <div className="space-y-2">
              {attrRows.map((row, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(e) =>
                      setAttrRows((prev) =>
                        prev.map((r, i) => (i === index ? { ...r, key: e.target.value } : r)),
                      )
                    }
                    placeholder="Clave (ej. Talla)"
                    aria-label="Nombre del atributo"
                    className="min-h-11 w-1/2 rounded-md border border-line bg-surface px-2.5 text-sm text-fg focus:border-accent"
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) =>
                      setAttrRows((prev) =>
                        prev.map((r, i) => (i === index ? { ...r, value: e.target.value } : r)),
                      )
                    }
                    placeholder="Valor (ej. M)"
                    aria-label="Valor del atributo"
                    className="min-h-11 w-1/2 rounded-md border border-line bg-surface px-2.5 text-sm text-fg focus:border-accent"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Quitar atributo"
                    onClick={() => setAttrRows((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="size-4 text-muted" aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:justify-between">
          {isEdit ? (
            <Button
              variant="danger"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={saveMutation.isPending}
            >
              Archivar
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit" loading={saveMutation.isPending}>
              {isEdit ? "Guardar cambios" : "Crear producto"}
            </Button>
          </div>
        </div>
      </form>

      <Dialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="¿Archivar producto?"
        description={
          product
            ? `Se realizará borrado lógico de "${product.name}". Dejará de aparecer en el POS y catálogo.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              Confirmar borrado
            </Button>
          </>
        }
      />
    </>
  );
}
