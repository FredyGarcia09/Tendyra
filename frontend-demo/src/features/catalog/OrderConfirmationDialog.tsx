import { motion } from "motion/react";
import { CheckCircle2, Clock3 } from "lucide-react";
import { Badge, Button, Dialog } from "@/design/components/ui";
import { fadeUp } from "@/design/motion";
import type { Business, Order } from "@/data/types";
import { DELIVERY_LABELS } from "@/data/types";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";

export interface OrderConfirmationDialogProps {
  order: Order | null;
  business: Business;
  onClose: () => void;
}

export function OrderConfirmationDialog({
  order,
  business,
  onClose,
}: OrderConfirmationDialogProps) {
  return (
    <Dialog
      open={order !== null}
      onClose={onClose}
      title="Pedido recibido"
      description={business.name}
      footer={
        <Button onClick={onClose} className="w-full sm:w-auto">
          Entendido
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
          <div className="flex items-center justify-between border-b border-line bg-surface-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-accent" aria-hidden />
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
                Pedido registrado
              </span>
            </div>
            <Badge tone="warning">Pendiente de confirmación</Badge>
          </div>

          <div className="px-4 py-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
              Número de pedido
            </p>
            <p className="num mt-0.5 font-mono text-3xl font-semibold tracking-tight text-fg">
              #{order.number}
            </p>
            <p className="mt-1 text-xs text-muted">{formatDateTime(order.createdAt)}</p>
          </div>

          <div className="ticket-edge space-y-2 px-4 py-4">
            <ul className="space-y-2 text-sm">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-start justify-between gap-3">
                  <span className="min-w-0 text-fg">
                    <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                    {item.name}
                  </span>
                  <span className="num shrink-0 text-muted">
                    {formatMoney(item.unitPriceCents * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-line bg-surface-2 px-4 py-3 text-xs text-muted">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{DELIVERY_LABELS[order.deliveryType]}</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock3 className="size-3" aria-hidden />
                {order.estimatedMinutes}–{order.estimatedMinutes + 6} min
              </span>
            </div>
            {order.address ? <p className="mt-1 text-fg">{order.address}</p> : null}
          </div>

          <div className="ticket-edge flex items-center justify-between px-4 py-3.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted">Total</span>
            <span className="num text-lg font-semibold text-fg">
              {formatMoney(order.totalCents)}
            </span>
          </div>

          <div className="border-t border-line px-4 py-3 text-xs leading-relaxed text-muted">
            La sucursal revisará tu pedido. Cuando lo apruebe, el Concierge responderá con el
            estado actualizado y comenzará la preparación.
          </div>
        </motion.div>
      ) : null}
    </Dialog>
  );
}
