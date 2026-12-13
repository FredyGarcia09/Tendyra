import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/design/cn";
import { Badge, Button, Card } from "@/design/components/ui";
import { formatMoney } from "@/lib/money";
import type { PublicProduct } from "./types";

export interface ProductCardProps {
  product: PublicProduct;
  currency: string;
  categoryName?: string;
  quantity: number;
  onAdd: () => void;
  onQuantityChange: (nextQty: number) => void;
}

function isSafeImageUrl(url: string | null): url is string {
  if (!url) return false;
  return url.startsWith("https://") || url.startsWith("http://") || url.startsWith("/");
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((s) => s.trim());
}

function extractAttributes(attributes?: Record<string, unknown>): {
  unitLabel: string | null;
  tags: string[];
  specs: string[];
  fallbackPairs: Array<[string, string]>;
} {
  if (!attributes) {
    return { unitLabel: null, tags: [], specs: [], fallbackPairs: [] };
  }
  const unitLabel =
    typeof attributes.unit_label === "string" && attributes.unit_label.trim()
      ? attributes.unit_label.trim()
      : null;
  const tags = readStringArray(attributes.tags);
  const specs = readStringArray(attributes.specs);

  const fallbackPairs: Array<[string, string]> = [];
  if (specs.length === 0) {
    for (const [k, v] of Object.entries(attributes)) {
      if (k === "unit_label" || k === "tags" || k === "specs") continue;
      if (typeof v === "string" || typeof v === "number") {
        fallbackPairs.push([k, String(v)]);
      }
      if (fallbackPairs.length >= 2) break;
    }
  }

  return { unitLabel, tags, specs, fallbackPairs };
}

export function ProductCard({
  product,
  currency,
  categoryName,
  quantity,
  onAdd,
  onQuantityChange,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = isSafeImageUrl(product.image_url) && !imgFailed;
  const { unitLabel, tags, specs, fallbackPairs } = extractAttributes(product.attributes);
  const monogram = product.name.trim().slice(0, 2).toUpperCase() || "TD";

  const tracksStock =
    product.track_stock === true ||
    (product.track_stock !== false && typeof product.stock_qty === "number");
  const stockQty = typeof product.stock_qty === "number" ? product.stock_qty : null;
  const threshold = typeof product.low_stock_threshold === "number" ? product.low_stock_threshold : 5;

  const isOutOfStock =
    product.is_active === false || (tracksStock && stockQty !== null && stockQty <= 0);
  const isLowStock =
    !isOutOfStock && tracksStock && stockQty !== null && stockQty > 0 && stockQty <= threshold;
  const maxQty = tracksStock && stockQty !== null ? stockQty : 99;

  return (
    <Card className={cn("flex h-full flex-col justify-between p-4 sm:p-5", isOutOfStock && "opacity-70")}>
      <div className="space-y-3.5">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-line bg-surface-2">
          {showImage ? (
            <img
              src={product.image_url ?? undefined}
              alt={product.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-surface-2 text-muted">
              <span className="font-display text-3xl italic text-fg/80">{monogram}</span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
                {product.sku}
              </span>
            </div>
          )}

          {categoryName ? (
            <Badge className="absolute top-2.5 left-2.5 bg-bg/90 text-fg">{categoryName}</Badge>
          ) : null}

          {tags[0] ? (
            <Badge tone="accent" className="absolute top-2.5 right-2.5 bg-bg/90">
              {tags[0]}
            </Badge>
          ) : null}

          {isOutOfStock ? (
            <span className="absolute inset-x-0 bottom-0 border-t border-line bg-bg/90 py-1 text-center font-mono text-[10px] uppercase tracking-widest text-muted">
              Agotado
            </span>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold leading-snug text-fg">{product.name}</h3>
            <span className="num shrink-0 text-base font-medium text-fg">
              {formatMoney(product.price_cents, currency)}
            </span>
          </div>

          {unitLabel ? (
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted">{unitLabel}</p>
          ) : null}

          {product.description ? (
            <p className="line-clamp-2 text-sm leading-relaxed text-muted">{product.description}</p>
          ) : null}

          {specs.length > 0 || tags.length > 1 || fallbackPairs.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {specs.slice(0, 3).map((spec) => (
                <span
                  key={spec}
                  className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted"
                >
                  {spec}
                </span>
              ))}
              {tags.slice(1, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted"
                >
                  {tag}
                </span>
              ))}
              {fallbackPairs.map(([k, v]) => (
                <span
                  key={k}
                  className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted"
                >
                  {k}: {v}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 border-t border-line/70 pt-3">
        {quantity === 0 ? (
          <Button
            type="button"
            variant="secondary"
            disabled={isOutOfStock}
            onClick={onAdd}
            className="w-full hover:border-accent"
            aria-label={`Agregar ${product.name} al carrito`}
          >
            <Plus className="size-4 text-accent" aria-hidden />
            <span>{isOutOfStock ? "Sin existencia" : "Agregar"}</span>
          </Button>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-md border border-accent-strong/70 bg-surface-2 p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onQuantityChange(quantity - 1)}
              aria-label={`Disminuir cantidad de ${product.name}`}
            >
              <Minus className="size-4" aria-hidden />
            </Button>
            <span className="num text-sm font-semibold text-fg" aria-label={`Cantidad de ${product.name}: ${quantity}`}>
              {quantity} en pedido
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={quantity >= maxQty}
              onClick={() => onQuantityChange(quantity + 1)}
              aria-label={`Aumentar cantidad de ${product.name}`}
            >
              <Plus className="size-4 text-accent" aria-hidden />
            </Button>
          </div>
        )}

        {isLowStock ? (
          <p className="mt-2 text-center font-mono text-[10px] text-accent">
            Quedan {stockQty} · pide antes de que se agoten
          </p>
        ) : null}
      </div>
    </Card>
  );
}
