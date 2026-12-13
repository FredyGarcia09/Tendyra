import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Badge, Button, Dialog } from "@/design/components/ui";
import { useDemoStore } from "@/data/store";
import type { Business, Order } from "@/data/types";
import { DELIVERY_LABELS } from "@/data/types";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { OrderStatusBadge } from "@/features/shared/StatusBadge";

export interface OrderLookupDialogProps {
  open: boolean;
  onClose: () => void;
  business: Business;
}

export function OrderLookupDialog({ open, onClose, business }: OrderLookupDialogProps) {
  const state = useDemoStore();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Order | null>(null);
  const [searched, setSearched] = useState(false);

  const orders = state.orders
    .filter((order) => order.businessSlug === business.slug)
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    const digits = term.replace(/\D/g, "");
    const byNumber = orders.find((order) => String(order.number) === term.replace("#", ""));
    const byPhone =
      digits.length >= 4
        ? orders.find((order) =>
            order.customerPhone.replace(/\D/g, "").endsWith(digits.slice(-10)),
          )
        : undefined;
    const byName = orders.find((order) =>
      order.customerName.toLowerCase().includes(term.toLowerCase()),
    );
    setResult(byNumber ?? byPhone ?? byName ?? null);
    setSearched(true);
  }

  function handleClose() {
    setQuery("");
    setResult(null);
    setSearched(false);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Consultar un pedido"
      description={`Estado de los pedidos de ${business.name}.`}
      footer={
        <Button variant="secondary" onClick={handleClose}>
          Listo
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="flex-1">
          <label htmlFor="order-lookup" className="sr-only">
            Número de pedido o teléfono
          </label>
          <input
            id="order-lookup"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Número de pedido o teléfono"
            className="min-h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted/60 focus:border-accent"
          />
        </div>
        <Button type="submit" disabled={!query.trim()}>
          <Search className="size-4" aria-hidden />
          Buscar
        </Button>
      </form>

      {searched && !result ? (
        <div className="mt-4 rounded-md border border-line bg-surface-2 p-4 text-sm text-muted">
          No encontramos un pedido con esos datos. Revisa el número del ticket o el teléfono con el
          que se registró.
        </div>
      ) : null}

      {result ? (
        <div className="mt-4 space-y-4 rounded-lg border border-line bg-bg p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Pedido</p>
              <p className="num font-mono text-2xl font-semibold text-fg">#{result.number}</p>
              <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(result.createdAt)}</p>
            </div>
            <OrderStatusBadge status={result.status} />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone="neutral">{DELIVERY_LABELS[result.deliveryType]}</Badge>
            <span>{result.customerName}</span>
            {result.customerPhone ? <span className="font-mono">{result.customerPhone}</span> : null}
          </div>

          <ul className="divide-y divide-line rounded-md border border-line bg-surface-2">
            {result.items.map((item) => (
              <li
                key={`${result.id}-${item.productId}`}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
              >
                <span className="text-fg">
                  <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                  {item.name}
                </span>
                <span className="num text-muted">
                  {formatMoney(item.unitPriceCents * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between border-t border-line pt-3">
            <span className="text-xs text-muted">
              {result.status === "pendiente"
                ? "La sucursal todavía debe confirmarlo."
                : result.status === "en_preparacion"
                  ? "Ya está en preparación."
                  : result.status === "lista"
                    ? result.deliveryType === "domicilio"
                      ? "Listo, está por salir a reparto."
                      : "Listo para recoger en sucursal."
                    : result.status === "entregada"
                      ? "Entregado. ¡Gracias!"
                      : "Pedido cancelado."}
            </span>
            <span className="num text-lg font-semibold text-fg">
              {formatMoney(result.totalCents)}
            </span>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
