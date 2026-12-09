import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Badge, Button, Dialog, Drawer, Skeleton, toast } from "@/design/components/ui";
import { ApiError, api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import {
  CHANNEL_LABELS,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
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
              <Badge tone={ORDER_STATUS_TONES[order.status]}>
                {ORDER_STATUS_LABELS[order.status]}
              </Badge>
              <Badge tone="neutral">{CHANNEL_LABELS[order.channel] ?? order.channel}</Badge>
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

            <dl className="grid grid-cols-2 gap-3 rounded-md border border-line bg-surface-2 p-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Fecha</dt>
                <dd className="font-mono text-xs text-fg">
                  {new Date(order.placed_at).toLocaleString("es-MX")}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Cliente</dt>
                <dd className="text-fg">{order.customer_name || "Mostrador"}</dd>
                {order.customer_phone ? (
                  <dd className="font-mono text-xs text-muted">{order.customer_phone}</dd>
                ) : null}
              </div>
            </dl>

            {order.notes ? (
              <p className="rounded-md border border-line p-3 text-xs text-muted">
                Nota: {order.notes}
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

            <div className="ticket-edge flex items-baseline justify-between pt-3">
              <div>
                <p className="text-xs text-muted">Subtotal</p>
                <p className="num text-sm text-muted">{formatMoney(order.subtotal_cents)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted">Total</p>
                <p className="num text-2xl font-semibold text-fg">
                  {formatMoney(order.total_cents)}
                </p>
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
