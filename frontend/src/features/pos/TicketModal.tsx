import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CheckCircle2, Clock3, Printer } from "lucide-react";
import { Badge, Button } from "@/design/components/ui";
import { easeOutExpo } from "@/design/motion";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, type TicketReceipt } from "./types";

export interface TicketModalProps {
  receipt: TicketReceipt | null;
  onClose: () => void;
}

export function TicketModal({ receipt, onClose }: TicketModalProps) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence>
      {receipt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ticket impreso"
        >
          <motion.div
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-bg/80 backdrop-blur-xs"
          />

          <motion.article
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -28, scale: 0.97 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: reduced ? 0.01 : 0.36, ease: easeOutExpo }}
            className="relative z-10 w-full max-w-sm overflow-hidden rounded-lg border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line bg-surface-2 px-5 py-3">
              <div className="flex items-center gap-2">
                <Printer className="size-4 text-accent" aria-hidden />
                <span className="font-mono text-xs uppercase tracking-widest text-muted">
                  Ticket impreso
                </span>
              </div>
              {receipt.offline ? (
                <Badge tone="warning">
                  <Clock3 className="size-3" aria-hidden />
                  En cola offline
                </Badge>
              ) : (
                <Badge tone="success">
                  <CheckCircle2 className="size-3" aria-hidden />
                  Confirmado
                </Badge>
              )}
            </div>

            <div className="space-y-4 px-5 py-5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="font-display text-2xl text-fg">
                    {receipt.orderNumber !== null ? `Orden #${receipt.orderNumber}` : "Venta en cola"}
                  </p>
                  <p className="font-mono text-xs text-muted">
                    {formatDateTime(receipt.placedAt)}
                  </p>
                </div>
                <span className="font-mono text-xs text-muted">POS</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-surface-2 px-3 py-2 text-xs text-muted">
                {receipt.customerName ? <span className="text-fg">{receipt.customerName}</span> : null}
                {receipt.customerPhone ? <span className="num font-mono">{receipt.customerPhone}</span> : null}
                <span>Pago: {PAYMENT_METHOD_LABELS[receipt.paymentMethod]}</span>
              </div>

              <div className="ticket-edge pt-3">
                <ul className="space-y-2 text-sm">
                  {receipt.items.map((item, idx) => (
                    <li key={`${item.product_id}-${idx}`} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-fg">
                          <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                          {item.name}
                        </p>
                        {item.notes ? <p className="text-xs text-muted">{item.notes}</p> : null}
                      </div>
                      <span className="num shrink-0 text-fg">
                        {formatMoney(item.unit_price_cents * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {receipt.notes ? (
                <p className="border-t border-line pt-2 text-xs text-muted">Nota: {receipt.notes}</p>
              ) : null}

              <div className="ticket-edge flex items-baseline justify-between pt-3">
                <span className="text-sm font-medium text-muted">
                  {receipt.offline ? "Total estimado" : "Total"}
                </span>
                <span className="num text-xl font-semibold text-fg">
                  {formatMoney(receipt.totalCents)}
                </span>
              </div>

              {receipt.offline ? (
                <p className="text-xs text-muted">
                  Guardada en IndexedDB. Se enviará al servidor automáticamente al recuperar conexión.
                </p>
              ) : null}
            </div>

            <div className="ticket-edge bg-surface-2 px-5 py-4">
              <Button variant="primary" className="w-full" onClick={onClose}>
                Nueva venta
              </Button>
            </div>
          </motion.article>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
