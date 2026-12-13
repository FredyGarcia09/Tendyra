import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock3,
  MapPin,
  Phone,
  XCircle,
} from "lucide-react";
import { Badge, Button, Dialog, Drawer, toast } from "@/design/components/ui";
import { cn } from "@/design/cn";
import {
  advanceOrder,
  approveOrder,
  cancelOrder,
  useDemoStore,
} from "@/data/store";
import {
  DELIVERY_LABELS,
  ORDER_FLOW,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
} from "@/data/types";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { ChannelBadge, OrderStatusBadge } from "@/features/shared/StatusBadge";

export interface OrderDetailDrawerProps {
  orderId: string | null;
  onClose: () => void;
}

export function OrderDetailDrawer({ orderId, onClose }: OrderDetailDrawerProps) {
  const state = useDemoStore();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const order = state.orders.find((item) => item.id === orderId) ?? null;

  const insufficientStock = useMemo(() => {
    if (!order || order.status !== "pendiente") return [];
    return order.items.filter((item) => {
      const product = state.products.find((candidate) => candidate.id === item.productId);
      return Boolean(product?.trackStock && product.stock < item.quantity);
    });
  }, [order, state.products]);

  if (!order) {
    return (
      <Drawer open={Boolean(orderId)} onClose={onClose} title="Pedido" side="right">
        <p className="text-sm text-muted">
          No encontramos este pedido. Puede que los datos se hayan restablecido.
        </p>
      </Drawer>
    );
  }

  const business = state.businesses.find((item) => item.slug === order.businessSlug);
  const currentIndex = ORDER_FLOW.indexOf(order.status);
  const canCancel =
    order.status === "pendiente" ||
    order.status === "en_preparacion" ||
    order.status === "lista";
  const timestamps: Partial<Record<string, string | undefined>> = {
    pendiente: order.createdAt,
    en_preparacion: order.approvedAt,
    lista: order.readyAt,
    entregada: order.completedAt,
  };

  function handleApprove() {
    if (!orderId) return;
    const updated = approveOrder(orderId);
    if (updated) {
      toast.success(
        `Pedido #${updated.number} aprobado. Inventario descontado y cocina notificada.`,
      );
    }
  }

  function handleAdvance() {
    if (!orderId) return;
    const updated = advanceOrder(orderId);
    if (!updated) return;
    if (updated.status === "lista") {
      toast.success(`Pedido #${updated.number} listo para entregar.`);
    } else if (updated.status === "entregada") {
      toast.success(`Pedido #${updated.number} entregado.`);
    }
  }

  function handleCancel() {
    if (orderId) {
      const updated = cancelOrder(orderId);
      if (updated) {
        toast.info(`Pedido #${updated.number} cancelado. El inventario fue restituido.`);
      }
    }
    setConfirmCancel(false);
  }

  return (
    <>
      <Drawer
        open={Boolean(orderId)}
        onClose={onClose}
        title={`Pedido #${order.number}`}
        side="right"
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <ChannelBadge channel={order.channel} />
            <Badge tone="neutral">{DELIVERY_LABELS[order.deliveryType]}</Badge>
            {order.paymentMethod ? (
              <Badge tone="neutral">{PAYMENT_LABELS[order.paymentMethod]}</Badge>
            ) : null}
          </div>

          {order.status === "cancelada" ? (
            <div className="rounded-md border border-line bg-surface-2 p-3 text-xs leading-relaxed text-muted">
              Este pedido fue cancelado
              {order.cancelledAt ? ` el ${formatDateTime(order.cancelledAt)}` : ""}. Si el
              inventario ya se había descontado, las existencias quedaron restituidas.
            </div>
          ) : (
            <div className="rounded-md border border-line bg-surface-2 p-3">
              <ol className="space-y-2.5">
                {ORDER_FLOW.map((status, index) => {
                  const done = index <= currentIndex;
                  const current = index === currentIndex;
                  const timestamp = timestamps[status];
                  return (
                    <li key={status} className="flex items-start gap-2.5">
                      <span
                        className={cn(
                          "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border",
                          done
                            ? "border-accent bg-accent text-on-accent"
                            : "border-line bg-surface text-muted",
                        )}
                        aria-hidden
                      >
                        {done ? <Check className="size-3" /> : <span className="size-1.5 rounded-full bg-graphite-500" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "text-xs font-medium",
                            current ? "text-fg" : done ? "text-graphite-200" : "text-muted",
                          )}
                        >
                          {ORDER_STATUS_LABELS[status]}
                        </p>
                        <p className="font-mono text-[10px] text-muted">
                          {timestamp ? formatDateTime(timestamp) : "En espera"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <div className="grid gap-3 rounded-md border border-line bg-surface-2 p-3 text-sm sm:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Cliente</p>
              <p className="mt-1 text-fg">{order.customerName}</p>
              {order.customerPhone ? (
                <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-muted">
                  <Phone className="size-3" aria-hidden />
                  {order.customerPhone}
                </p>
              ) : null}
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Entrega</p>
              <p className="mt-1 text-fg">{DELIVERY_LABELS[order.deliveryType]}</p>
              {order.address ? (
                <p className="mt-0.5 inline-flex items-start gap-1 text-xs leading-relaxed text-muted">
                  <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden />
                  {order.address}
                </p>
              ) : null}
              <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-muted">
                <Clock3 className="size-3" aria-hidden />
                Estimado: {order.estimatedMinutes}–{order.estimatedMinutes + 6} min
              </p>
            </div>
          </div>

          {order.notes ? (
            <p className="rounded-md border border-line p-3 text-xs leading-relaxed text-muted">
              <span className="font-medium text-fg">Nota del cliente:</span> {order.notes}
            </p>
          ) : null}

          <div className="space-y-2">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-muted">Artículos</h3>
            <ul className="divide-y divide-line rounded-md border border-line bg-surface-2">
              {order.items.map((item) => (
                <li
                  key={`${order.id}-${item.productId}`}
                  className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="text-fg">
                      <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                      {item.name}
                    </p>
                    {item.notes ? <p className="text-xs text-muted">{item.notes}</p> : null}
                  </div>
                  <span className="num shrink-0 font-medium text-fg">
                    {formatMoney(item.unitPriceCents * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="ticket-edge space-y-1.5 pt-3">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Subtotal</span>
              <span className="num">{formatMoney(order.subtotalCents)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Envío</span>
              <span className="num">{formatMoney(order.deliveryFeeCents)}</span>
            </div>
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-sm font-medium text-fg">Total</span>
              <span className="num text-2xl font-semibold text-fg">
                {formatMoney(order.totalCents)}
              </span>
            </div>
          </div>

          {insufficientStock.length > 0 ? (
            <div className="flex items-start gap-2 rounded-md border border-accent-strong bg-surface-2 p-3 text-xs leading-relaxed text-fg">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              <span>
                Algunos artículos ya no tienen existencia suficiente. Al aprobar, el inventario se
                ajustará a cero en las piezas afectadas.
              </span>
            </div>
          ) : null}

          {order.status === "pendiente" ? (
            <div className="space-y-3 rounded-md border border-accent-strong/60 bg-surface-2 p-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-fg">Este pedido espera tu aprobación</p>
                <p className="text-xs leading-relaxed text-muted">
                  Al aprobarlo pasa a preparación, se descuenta inventario y el cliente puede ver
                  el cambio al preguntar al Concierge.
                </p>
              </div>
              <Button size="lg" className="w-full" onClick={handleApprove}>
                <CheckCircle2 className="size-4" aria-hidden />
                Aprobar pedido
              </Button>
            </div>
          ) : null}

          {order.status === "en_preparacion" ? (
            <Button size="lg" className="w-full" onClick={handleAdvance}>
              <CheckCircle2 className="size-4" aria-hidden />
              Marcar como listo
            </Button>
          ) : null}

          {order.status === "lista" ? (
            <Button size="lg" className="w-full" onClick={handleAdvance}>
              <CheckCircle2 className="size-4" aria-hidden />
              Marcar como entregado
            </Button>
          ) : null}

          {canCancel ? (
            <div className="border-t border-line pt-3">
              <Button variant="danger" className="w-full" onClick={() => setConfirmCancel(true)}>
                <XCircle className="size-4" aria-hidden />
                Cancelar pedido
              </Button>
            </div>
          ) : null}

          {business ? (
            <p className="text-center font-mono text-[10px] text-muted">
              {business.name} · Pedido recibido desde {order.channel === "concierge" ? "el Concierge" : order.channel === "catalogo" ? "el catálogo" : order.channel === "whatsapp" ? "WhatsApp" : "el mostrador"}
            </p>
          ) : null}
        </div>
      </Drawer>

      <Dialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={`¿Cancelar el pedido #${order.number}?`}
        description={
          order.stockApplied
            ? "El pedido se marcará como cancelado y las existencias descontadas se restituirán al inventario."
            : "El pedido se marcará como cancelado. Aún no había descontado inventario."
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
              Volver
            </Button>
            <Button variant="danger" onClick={handleCancel}>
              Confirmar cancelación
            </Button>
          </>
        }
      />
    </>
  );
}
