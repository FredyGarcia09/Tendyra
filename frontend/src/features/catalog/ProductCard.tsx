import { useState } from "react";
import { Minus, Plus } from "lucide-react";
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

function formatAttributePairs(attributes?: Record<string, unknown>): Array<[string, string]> {
  if (!attributes) return [];
  const entries: Array<[string, string]> = [];
  for (const [k, v] of Object.entries(attributes)) {
    if (typeof v === "string" || typeof v === "number") {
      entries.push([k, String(v)]);
    }
    if (entries.length >= 2) break;
  }
  return entries;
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
  const attrs = formatAttributePairs(product.attributes);
  const monogram = product.name.trim().slice(0, 2).toUpperCase() || "TD";

  return (
    <Card className="flex h-full flex-col justify-between p-4 sm:p-5">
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
        </div>

        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold leading-snug text-fg">{product.name}</h3>
            <span className="num shrink-0 text-base font-medium text-fg">
              {formatMoney(product.price_cents, currency)}
            </span>
          </div>

          {product.description ? (
            <p className="line-clamp-2 text-sm leading-relaxed text-muted">{product.description}</p>
          ) : null}

          {attrs.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {attrs.map(([k, v]) => (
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

      <div className="mt-4 pt-3 border-t border-line/70">
        {quantity === 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={onAdd}
            className="w-full hover:border-accent"
            aria-label={`Agregar ${product.name} al carrito`}
          >
            <Plus className="size-4 text-accent" aria-hidden />
            <span>Agregar</span>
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
              onClick={() => onQuantityChange(quantity + 1)}
              aria-label={`Aumentar cantidad de ${product.name}`}
            >
              <Plus className="size-4 text-accent" aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
