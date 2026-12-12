import { useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import { Button, Drawer, Input, Select, Textarea, toast } from "@/design/components/ui";
import { createProduct, updateProduct, type ProductInput } from "@/data/store";
import type { Category, Product } from "@/data/types";
import { centsToInput, parseMoneyToCents } from "@/lib/money";

export interface ProductDialogProps {
  open: boolean;
  businessSlug: string;
  product: Product | null;
  categories: Category[];
  defaultCategoryId?: string;
  onClose: () => void;
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ProductDialog({
  open,
  businessSlug,
  product,
  categories,
  defaultCategoryId,
  onClose,
}: ProductDialogProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={product ? "Editar producto" : "Nuevo producto"}
      side="right"
    >
      <ProductForm
        key={`${product?.id ?? "new"}-${open ? "open" : "closed"}`}
        businessSlug={businessSlug}
        product={product}
        categories={categories}
        defaultCategoryId={defaultCategoryId}
        onClose={onClose}
      />
    </Drawer>
  );
}

function ProductForm({
  businessSlug,
  product,
  categories,
  defaultCategoryId,
  onClose,
}: Omit<ProductDialogProps, "open">) {
  const firstCategory = categories[0]?.id ?? "";
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState(
    product?.categoryId ?? defaultCategoryId ?? firstCategory,
  );
  const [price, setPrice] = useState(product ? centsToInput(product.priceCents) : "");
  const [unitLabel, setUnitLabel] = useState(product?.unitLabel ?? "Pieza");
  const [description, setDescription] = useState(product?.description ?? "");
  const [ingredients, setIngredients] = useState(product?.ingredients.join(", ") ?? "");
  const [tags, setTags] = useState(product?.tags.join(", ") ?? "");
  const [specs, setSpecs] = useState(product?.specs.join(", ") ?? "");
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [lowStock, setLowStock] = useState(String(product?.lowStockThreshold ?? 3));
  const [prepMinutes, setPrepMinutes] = useState(String(product?.prepMinutes ?? 5));
  const [available, setAvailable] = useState(product?.available ?? true);
  const [trackStock, setTrackStock] = useState(product?.trackStock ?? true);
  const [featured, setFeatured] = useState(product?.featured ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const priceCents = parseMoneyToCents(price);
    if (!name.trim()) nextErrors.name = "Escribe el nombre del producto.";
    if (!categoryId) nextErrors.category = "Elige una categoría.";
    if (priceCents === null || priceCents <= 0) {
      nextErrors.price = "Escribe un precio válido en pesos.";
    }
    const stockNumber = Number(stock);
    if (!Number.isFinite(stockNumber) || stockNumber < 0) {
      nextErrors.stock = "La existencia debe ser un número igual o mayor a cero.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const input: ProductInput = {
      categoryId,
      name: name.trim(),
      description: description.trim(),
      priceCents: priceCents ?? 0,
      unitLabel: unitLabel.trim() || "Pieza",
      ingredients: splitList(ingredients),
      tags: splitList(tags),
      specs: splitList(specs),
      available,
      trackStock,
      stock: Math.max(0, Math.floor(Number(stock))),
      lowStockThreshold: Math.max(0, Math.floor(Number(lowStock) || 0)),
      prepMinutes: Math.max(1, Math.floor(Number(prepMinutes) || 1)),
      featured,
    };

    if (product) {
      updateProduct(businessSlug, product.id, input);
      toast.success("Producto actualizado.");
    } else {
      createProduct(businessSlug, input);
      toast.success("Producto creado y disponible en el catálogo.");
    }
    onClose();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Nombre"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Pizza Margarita"
          error={errors.name}
          autoFocus
        />
        <Input
          label="Precio (MXN)"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          placeholder="219.00"
          inputMode="decimal"
          error={errors.price}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Categoría"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          error={errors.category}
        >
          <option value="">Elige una categoría</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Input
          label="Presentación"
          value={unitLabel}
          onChange={(event) => setUnitLabel(event.target.value)}
          placeholder="Pizza 32 cm"
          hint="Se muestra junto al precio."
        />
      </div>

      <Textarea
        label="Descripción"
        rows={2}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="San Marzano, mozzarella y albahaca fresca."
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Ingredientes o material"
          value={ingredients}
          onChange={(event) => setIngredients(event.target.value)}
          placeholder="Tomate, mozzarella, albahaca"
          hint="Sepáralos con comas."
        />
        <Input
          label="Etiquetas"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
          placeholder="Vegetariano, Favorito"
          hint="Se muestran como distintivos."
        />
      </div>

      <Input
        label="Detalles breves"
        value={specs}
        onChange={(event) => setSpecs(event.target.value)}
        placeholder="Pizza 32 cm, Masa madre 48 h"
        hint="Especificaciones separadas por comas."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Input
          label="Existencias"
          type="number"
          inputMode="numeric"
          min={0}
          disabled={!trackStock}
          value={stock}
          onChange={(event) => setStock(event.target.value)}
          error={errors.stock}
        />
        <Input
          label="Alerta de baja"
          type="number"
          inputMode="numeric"
          min={0}
          disabled={!trackStock}
          value={lowStock}
          onChange={(event) => setLowStock(event.target.value)}
        />
        <Input
          label="Preparación (min)"
          type="number"
          inputMode="numeric"
          min={1}
          value={prepMinutes}
          onChange={(event) => setPrepMinutes(event.target.value)}
        />
      </div>

      <div className="space-y-1.5 rounded-md border border-line bg-surface-2 p-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={available}
            onChange={(event) => setAvailable(event.target.checked)}
            className="size-4 accent-accent"
          />
          Disponible en catálogo y caja
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={trackStock}
            onChange={(event) => setTrackStock(event.target.checked)}
            className="size-4 accent-accent"
          />
          Controlar existencias
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={featured}
            onChange={(event) => setFeatured(event.target.checked)}
            className="size-4 accent-accent"
          />
          Destacar en recomendaciones del Concierge
        </label>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit">
          <Save className="size-4" aria-hidden />
          {product ? "Guardar cambios" : "Crear producto"}
        </Button>
      </div>
    </form>
  );
}
