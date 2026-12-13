import { Minus, Plus } from "lucide-react";
import { Badge, Button, Card } from "@/design/components/ui";
import type { Product } from "@/data/types";
import { formatMoney } from "@/lib/money";

export interface ProductCardProps {
  product: Product;
  categoryName?: string;
  quantity: number;
  onAdd: () => void;
  onQuantityChange: (quantity: number) => void;
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter((part) => part.length > 2)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProductCard({
  product,
  categoryName,
  quantity,
  onAdd,
  onQuantityChange,
}: ProductCardProps) {
  const out = !product.available || (product.trackStock && product.stock <= 0);
  const max = product.trackStock ? product.stock : 99;
  const low =
    product.available && product.trackStock && product.stock > 0 && product.stock <= product.lowStockThreshold;

  return (
    <Card className={`flex h-full flex-col justify-between p-4 sm:p-5 ${out ? "opacity-65" : ""}`}>
      <div className="space-y-3.5">
        <div className="relative flex aspect-[5/3] w-full items-center justify-center overflow-hidden rounded-md border border-line bg-surface-2">
          <span
            className="absolute inset-0"
            aria-hidden
            style={{
              background:
                "radial-gradient(circle at 30% 20%, color-mix(in oklab, var(--color-accent) 20%, transparent), transparent 62%), linear-gradient(135deg, transparent, color-mix(in oklab, var(--color-ink-700) 50%, transparent))",
            }}
          />
          <span
            className="absolute inset-0 opacity-30"
            aria-hidden
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--color-line) 1px, transparent 1px), linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />
          <span className="relative font-display text-6xl italic leading-none text-fg/80">
            {initials(product.name)}
          </span>
          {categoryName ? (
            <Badge className="absolute top-2.5 left-2.5 bg-bg/90 text-fg">{categoryName}</Badge>
          ) : null}
          {product.tags[0] ? (
            <Badge tone="accent" className="absolute top-2.5 right-2.5 bg-bg/80">
              {product.tags[0]}
            </Badge>
          ) : null}
          {out ? (
            <span className="absolute inset-x-0 bottom-0 border-t border-line bg-bg/90 py-1 text-center font-mono text-[10px] uppercase tracking-widest text-muted">
              Agotado por hoy
            </span>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold leading-snug text-fg">{product.name}</h3>
            <span className="num shrink-0 text-base font-medium text-fg">
              {formatMoney(product.priceCents)}
            </span>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
            {product.unitLabel}
          </p>
          <p className="line-clamp-2 text-sm leading-relaxed text-muted">{product.description}</p>
          {product.specs.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {product.specs.slice(0, 2).map((spec) => (
                <span
                  key={spec}
                  className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted"
                >
                  {spec}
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
            disabled={out}
            onClick={onAdd}
            className="w-full hover:border-accent"
            aria-label={`Agregar ${product.name} al pedido`}
          >
            <Plus className="size-4 text-accent" aria-hidden />
            {out ? "Sin existencia" : "Agregar al pedido"}
          </Button>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-md border border-accent-strong/70 bg-surface-2 p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onQuantityChange(quantity - 1)}
              aria-label={`Disminuir cantidad de ${product.name}`}
              className="size-11 min-h-11"
            >
              <Minus className="size-4" aria-hidden />
            </Button>
            <span
              className="num text-sm font-semibold text-fg"
              aria-label={`Cantidad de ${product.name}: ${quantity}`}
            >
              {quantity} en pedido
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={quantity >= max}
              onClick={() => onQuantityChange(quantity + 1)}
              aria-label={`Aumentar cantidad de ${product.name}`}
              className="size-11 min-h-11"
            >
              <Plus className="size-4 text-accent" aria-hidden />
            </Button>
          </div>
        )}
        {low ? (
          <p className="mt-2 text-center font-mono text-[10px] text-accent">
            Quedan {product.stock} · pide antes de que se agoten
          </p>
        ) : null}
      </div>
    </Card>
  );
}
