import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, CheckCircle2, Clock3, MapPin, Phone, XCircle } from "lucide-react";
import { Badge, Button, Dialog, Drawer, Skeleton, toast } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { ChannelBadge, OrderStatusBadge } from "@/features/shared/StatusBadge";
import { ApiError, api } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import {
  FULFILLMENT_LABELS,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type Order,
  type OrderStatus,
} from "./types";

export interface OrderDetailDrawerProps {
  orderId: string | null;
  summaryOrder?: Order | null;
  onClose: () => void;
}

const PROGRESS_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
];

function getStatusTimestamp(order: Order, status: OrderStatus): string | null | undefined {
  switch (status) {
    case "pending":
      return order.placed_at;
    case "confirmed":
      return order.confirmed_at;
    case "preparing":
      return order.preparing_at;
    case "ready":
      return order.ready_at;
    case "completed":
      return order.completed_at;
    case "cancelled":
      return order.cancelled_at;
  }
}

export function OrderDetailDrawer({ orderId, summaryOrder, onClose }: OrderDetailDrawerProps) {
  const queryClient = useQueryClient();
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["order", orderId],
    enabled: Boolean(orderId),
    queryFn: ({ signal }) => api.get<Order>(`/orders/${orderId}`, undefined, signal),
    initialData: summaryOrder ?? undefined,
  });

  const order = detailQuery.data ?? summaryOrder ?? null;

  const statusMutation = useMutation({
    mutationFn: (status: OrderStatus) => {
      if (!orderId) throw new Error("Orden requerida");
      return api.patch<Order>(`/orders/${orderId}/status`, { status });
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData(["order", updated.id], updated);
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success(`Estado actualizado a ${ORDER_STATUS_LABELS[updated.status]}`);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo cambiar el estado");
      }
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => {
      if (!orderId) throw new Error("Orden requerida");
      return api.post<Order>(`/orders/${orderId}/cancel`);
    },
    onSuccess: async (updated) => {
      setConfirmCancelOpen(false);
      queryClient.setQueryData(["order", updated.id], updated);
      await queryClient.invalidateQueries({ queryKey: ["orders"] });
      toast.success(`Orden #${updated.number} cancelada y stock restituido`);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo cancelar la orden");
      }
    },
  });

  const nextAction = order ? NEXT_ORDER_STATUS[order.status] : undefined;
  const canCancel = Boolean(order && order.status !== "cancelled" && order.status !== "completed");
  const currentIndex = order ? PROGRESS_STATUSES.indexOf(order.status) : -1;

  return (
    <>
      <Drawer
        open={Boolean(orderId)}
        onClose={onClose}
        title={order ? `Orden #${order.number}` : "Detalle de orden"}
        side="right"
      >
        {detailQuery.isLoading && !order ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : detailQuery.isError && !order ? (
          <p className="text-sm text-accent">No se pudo cargar la orden.</p>
        ) : order ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <ChannelBadge channel={order.channel} />
              {order.fulfillment_type ? (
                <Badge tone="neutral">
                  {FULFILLMENT_LABELS[order.fulfillment_type] ?? order.fulfillment_type}
                </Badge>
              ) : null}
              {order.payment_method ? (
                <Badge tone="neutral">
                  {PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method}
                </Badge>
              ) : null}
              {order.needs_review ? (
                <Badge tone="accent">
                  <AlertTriangle className="size-3" aria-hidden />
                  needs_review · Revisar stock
                </Badge>
              ) : null}
            </div>

            {order.needs_review ? (
              <div className="rounded-md border border-accent-strong bg-surface-2 p-3 text-xs text-fg">
                Esta venta se registró offline y superó el inventario disponible al sincronizar.
                Verifica físicamente la existencia en inventario.
              </div>
            ) : null}

            {/* Timeline vertical */}
            {order.status === "cancelled" ? (
              <div className="rounded-md border border-line bg-surface-2 p-3 text-xs leading-relaxed text-muted">
                Este pedido fue cancelado
                {order.cancelled_at ? ` el ${formatDateTime(order.cancelled_at)}` : ""}. Si el
                inventario ya se había descontado, las existencias quedaron restituidas.
              </div>
            ) : (
              <div className="rounded-md border border-line bg-surface-2 p-3">
                <ol className="space-y-2.5" aria-label="Progreso del pedido">
                  {PROGRESS_STATUSES.map((st, index) => {
                    const timestamp = getStatusTimestamp(order, st);
                    const done = index <= currentIndex || Boolean(timestamp);
                    const current = index === currentIndex;
                    return (
                      <li key={st} className="flex items-start gap-2.5">
                        <span
                          className={cn(
                            "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border",
                            done
                              ? "border-accent bg-accent text-on-accent"
                              : "border-line bg-surface text-muted",
                          )}
                          aria-hidden
                        >
                          {done ? (
                            <Check className="size-3" />
                          ) : (
                            <span className="size-1.5 rounded-full bg-muted" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              "text-xs font-medium",
                              current ? "text-fg" : done ? "text-fg" : "text-muted",
                            )}
                          >
                            {ORDER_STATUS_LABELS[st]}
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

            <dl className="grid gap-3 rounded-md border border-line bg-surface-2 p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Cliente</dt>
                <dd className="mt-1 text-fg">{order.customer_name || "Mostrador"}</dd>
                {order.customer_phone ? (
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-muted">
                    <Phone className="size-3" aria-hidden />
                    {order.customer_phone}
                  </dd>
                ) : null}
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Entrega</dt>
                <dd className="mt-1 text-fg">
                  {order.fulfillment_type
                    ? FULFILLMENT_LABELS[order.fulfillment_type] ?? order.fulfillment_type
                    : "Mostrador"}
                </dd>
                {order.delivery_address ? (
                  <dd className="mt-0.5 inline-flex items-start gap-1 text-xs leading-relaxed text-muted">
                    <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden />
                    {order.delivery_address}
                  </dd>
                ) : null}
                {typeof order.estimated_minutes === "number" && order.estimated_minutes > 0 ? (
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-muted">
                    <Clock3 className="size-3" aria-hidden />
                    Estimado: {order.estimated_minutes}–{order.estimated_minutes + 6} min
                  </dd>
                ) : null}
              </div>
            </dl>

            {order.notes ? (
              <p className="rounded-md border border-line p-3 text-xs leading-relaxed text-muted">
                <span className="font-medium text-fg">Nota del cliente:</span> {order.notes}
              </p>
            ) : null}

            <div className="space-y-2">
              <h3 className="font-mono text-xs uppercase tracking-widest text-muted">
                Artículos
              </h3>
              {detailQuery.isFetching && !order.items ? (
                <Skeleton className="h-20 w-full" />
              ) : order.items && order.items.length > 0 ? (
                <ul className="divide-y divide-line rounded-md border border-line bg-surface-2">
                  {order.items.map((item, idx) => {
                    const lineTotal =
                      item.total_cents ??
                      (item.unit_price_cents !== undefined
                        ? item.unit_price_cents * item.quantity
                        : undefined);
                    return (
                      <li
                        key={item.id ?? `${item.product_id ?? "item"}-${idx}`}
                        className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="text-fg">
                            <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                            {item.product_name ?? item.name ?? "Producto"}
                          </p>
                          {item.notes ? <p className="text-xs text-muted">{item.notes}</p> : null}
                        </div>
                        {lineTotal !== undefined ? (
                          <span className="num shrink-0 font-medium text-fg">
                            {formatMoney(lineTotal)}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-muted">Sin desglose de artículos.</p>
              )}
            </div>

            <div className="ticket-edge space-y-1.5 pt-3">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Subtotal</span>
                <span className="num">{formatMoney(order.subtotal_cents)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Envío</span>
                <span className="num">{formatMoney(order.delivery_fee_cents ?? 0)}</span>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-sm font-medium text-fg">Total</span>
                <span className="num text-2xl font-semibold text-fg">
                  {formatMoney(order.total_cents)}
                </span>
              </div>
            </div>

            {order.status !== "cancelled" ? (
              <div className="space-y-3 border-t border-line pt-4">
                {nextAction ? (
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    loading={statusMutation.isPending}
                    onClick={() => statusMutation.mutate(nextAction.status)}
                  >
                    <CheckCircle2 className="size-4" aria-hidden />
                    {nextAction.label}
                  </Button>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="order-status-select" className="text-xs text-muted">
                    Cambiar estado manualmente
                  </label>
                  <select
                    id="order-status-select"
                    value={order.status}
                    disabled={statusMutation.isPending}
                    onChange={(e) => statusMutation.mutate(e.target.value as OrderStatus)}
                    className="min-h-11 rounded-md border border-line bg-surface-2 px-3 text-sm text-fg focus:border-accent"
                  >
                    {PROGRESS_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}

            {canCancel ? (
              <div className="border-t border-line pt-3">
                <Button
                  variant="danger"
                  className="w-full"
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  <XCircle className="size-4" aria-hidden />
                  Cancelar orden
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <Dialog
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title={order ? `¿Cancelar orden #${order.number}?` : "¿Cancelar orden?"}
        description="Esta acción marcará la orden como cancelada y restituirá automáticamente el stock en el inventario."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmCancelOpen(false)}>
              Volver
            </Button>
            <Button
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Confirmar cancelación
            </Button>
          </>
        }
      />
    </>
  );
}
