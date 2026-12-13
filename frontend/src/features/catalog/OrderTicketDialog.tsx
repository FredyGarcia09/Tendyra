import { CheckCircle2, Clock3, MapPin, Store, Truck } from "lucide-react";
import { motion } from "motion/react";
import { fadeUp } from "@/design/motion";
import { Badge, Button, Dialog } from "@/design/components/ui";
import { OrderStatusBadge } from "@/features/shared/StatusBadge";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import type { PublicOrder } from "./types";

export interface OrderTicketDialogProps {
  order: PublicOrder | null;
  storeName: string;
  currency: string;
  onClose: () => void;
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
};

export function OrderTicketDialog({ order, storeName, currency, onClose }: OrderTicketDialogProps) {
  const formattedNumber = order ? `#${String(order.number).padStart(4, "0")}` : "";
  const isDelivery = order?.fulfillment_type === "delivery";
  const showDeliveryFee =
    order !== null &&
    typeof order.delivery_fee_cents === "number" &&
    (isDelivery || order.delivery_fee_cents > 0);

  return (
    <Dialog
      open={order !== null}
      onClose={onClose}
      title="Orden confirmada"
      description={storeName}
      footer={
        <Button type="button" onClick={onClose} className="w-full sm:w-auto">
          Seguir explorando
        </Button>
      }
    >
      {order ? (
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="overflow-hidden rounded-lg border border-line bg-bg"
        >
          {/* Cabecera del ticket */}
          <div className="flex items-center justify-between bg-surface-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-accent" aria-hidden />
              <span className="font-mono text-xs uppercase tracking-widest text-muted">Ticket</span>
            </div>
            <OrderStatusBadge status={order.status} />
          </div>

          {/* Número de orden */}
          <div className="px-4 py-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted">Número de orden</p>
            <p className="num mt-1 font-mono text-3xl font-semibold tracking-tight text-fg">
              {formattedNumber}
            </p>
            <p className="mt-1 text-xs text-muted">{formatDateTime(order.placed_at)}</p>
            {order.customer_name || order.customer_phone ? (
              <div className="mt-3 space-y-0.5 text-xs text-muted">
                {order.customer_name ? <p className="text-fg">{order.customer_name}</p> : null}
                {order.customer_phone ? <p className="num">{order.customer_phone}</p> : null}
                {order.notes ? <p className="italic">Nota: {order.notes}</p> : null}
              </div>
            ) : null}
          </div>

          {/* Modalidad de entrega y tiempo estimado */}
          {order.fulfillment_type || typeof order.estimated_minutes === "number" || order.payment_method ? (
            <div className="space-y-1.5 border-t border-line bg-surface-2 px-4 py-3 text-xs text-muted">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-fg">
                  {isDelivery ? (
                    <Truck className="size-3.5 text-accent" aria-hidden />
                  ) : (
                    <Store className="size-3.5 text-accent" aria-hidden />
                  )}
                  {isDelivery ? "A domicilio" : "Recoger en sucursal"}
                </span>
                {typeof order.estimated_minutes === "number" ? (
                  <span className="num inline-flex items-center gap-1 font-mono text-fg">
                    <Clock3 className="size-3 text-accent" aria-hidden />
                    Espera estimada: {order.estimated_minutes} min
                  </span>
                ) : null}
              </div>

              {order.delivery_address ? (
                <p className="flex items-start gap-1.5 text-fg">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
                  <span>{order.delivery_address}</span>
                </p>
              ) : null}

              {order.payment_method ? (
                <div className="pt-0.5">
                  <Badge tone="neutral">
                    Pago: {PAYMENT_LABELS[order.payment_method] ?? order.payment_method}
                  </Badge>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Borde perforado + conceptos */}
          <div className="ticket-edge space-y-2 px-4 py-4">
            {order.items && order.items.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {order.items.map((item, idx) => {
                  const label = item.product_name ?? item.name ?? `Producto ${idx + 1}`;
                  const lineTotal =
                    item.line_total_cents ??
                    (item.unit_price_cents !== undefined ? item.unit_price_cents * item.quantity : undefined);
                  return (
                    <li key={item.id ?? `${item.product_id}-${idx}`} className="flex items-start justify-between gap-3">
                      <span className="text-fg">
                        <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                        {label}
                      </span>
                      {lineTotal !== undefined ? (
                        <span className="num shrink-0 text-muted">{formatMoney(lineTotal, currency)}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-muted">Tu pedido fue registrado correctamente en tienda.</p>
            )}
          </div>

          {/* Borde perforado + desglose servidor */}
          <div className="ticket-edge space-y-1.5 bg-surface-2 px-4 py-3.5">
            {showDeliveryFee ? (
              <>
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Subtotal</span>
                  <span className="num text-fg">{formatMoney(order.subtotal_cents, currency)}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Envío</span>
                  <span className="num text-fg">
                    {order.delivery_fee_cents === 0
                      ? "Sin costo"
                      : formatMoney(order.delivery_fee_cents ?? 0, currency)}
                  </span>
                </div>
              </>
            ) : null}
            <div className="flex items-center justify-between pt-0.5">
              <span className="font-mono text-xs uppercase tracking-widest text-muted">Total oficial</span>
              <span className="num text-lg font-semibold text-fg">
                {formatMoney(order.total_cents, currency)}
              </span>
            </div>
          </div>
        </motion.div>
      ) : null}
    </Dialog>
  );
}
