import { motion } from "motion/react";
import { CheckCircle2, Printer } from "lucide-react";
import { Badge, Button, Dialog } from "@/design/components/ui";
import { fadeUp } from "@/design/motion";
import type { Business, Order } from "@/data/types";
import { PAYMENT_LABELS } from "@/data/types";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";

export interface PosTicketDialogProps {
  order: Order | null;
  business: Business;
  onClose: () => void;
}

export function PosTicketDialog({ order, business, onClose }: PosTicketDialogProps) {
  return (
    <Dialog
      open={order !== null}
      onClose={onClose}
      title="Venta cobrada"
      description={`${business.name} · ${business.address}`}
      footer={
        <Button type="button" onClick={onClose} className="w-full sm:w-auto">
          Nueva venta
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
                Ticket de venta
              </span>
            </div>
            <Badge tone="success">Pagado</Badge>
          </div>

          <div className="px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Orden</p>
                <p className="num mt-0.5 font-mono text-3xl font-semibold tracking-tight text-fg">
                  #{order.number}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Fecha</p>
                <p className="mt-0.5 text-xs text-fg">{formatDateTime(order.createdAt)}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span>{order.customerName}</span>
              {order.customerPhone ? <span className="num">{order.customerPhone}</span> : null}
              <span>Pago: {order.paymentMethod ? PAYMENT_LABELS[order.paymentMethod] : "Efectivo"}</span>
            </div>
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

          {order.notes ? (
            <p className="border-t border-line px-4 py-3 text-xs text-muted">Nota: {order.notes}</p>
          ) : null}

          <div className="ticket-edge flex items-center justify-between bg-surface-2 px-4 py-3.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
              Total pagado
            </span>
            <span className="num text-xl font-semibold text-fg">
              {formatMoney(order.totalCents)}
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 border-t border-line px-4 py-2.5 font-mono text-[9px] uppercase tracking-widest text-muted">
            <Printer className="size-3" aria-hidden />
            {business.shortName} · Gracias por tu compra
          </div>
        </motion.div>
      ) : null}
    </Dialog>
  );
}
