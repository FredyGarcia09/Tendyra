import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/design/components/ui";
import { api, type Paged } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useCursorPagination } from "@/lib/useCursorPagination";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import {
  CHANNEL_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_OPTIONS,
  ORDER_STATUS_TONES,
  type Order,
  type OrderStatus,
} from "./types";

const PAGE_LIMIT = 20;

export default function OrdersPage() {
  const [statusFilter, setStatusFilter] = useState<"" | OrderStatus>("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const pagination = useCursorPagination();

  const ordersQuery = useQuery({
    queryKey: ["orders", { cursor: pagination.cursor, status: statusFilter, limit: PAGE_LIMIT }],
    queryFn: ({ signal }) =>
      api.get<Paged<Order>>(
        "/orders",
        {
          cursor: pagination.cursor,
          limit: PAGE_LIMIT,
          status: statusFilter || undefined,
        },
        signal,
      ),
  });

  const orders = ordersQuery.data?.data ?? [];
  const pageInfo = ordersQuery.data?.page;

  function handleStatusFilter(next: "" | OrderStatus) {
    setStatusFilter(next);
    pagination.reset();
  }

  return (
    <section className="mx-auto max-w-6xl space-y-4 pb-8">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Órdenes</p>
          <h1 className="font-display text-3xl text-fg">Historial de pedidos</h1>
        </div>
        <p className="font-mono text-xs text-muted">
          Página <span className="num text-fg">{pagination.page}</span>
        </p>
      </header>

      {/* Filtro por estado */}
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filtrar órdenes por estado"
      >
        {ORDER_STATUS_OPTIONS.map((opt) => {
          const active = statusFilter === opt.value;
          return (
            <button
              key={opt.value || "all"}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleStatusFilter(opt.value)}
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface text-muted hover:text-fg"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Contenido */}
      {ordersQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : ordersQuery.isError ? (
        <Card spotlight={false} className="space-y-3 border-accent-strong">
          <p className="text-sm text-accent">No se pudieron cargar las órdenes.</p>
          <Button variant="secondary" onClick={() => void ordersQuery.refetch()}>
            Reintentar
          </Button>
        </Card>
      ) : orders.length === 0 ? (
        <Card spotlight={false} className="py-12 text-center">
          <p className="text-sm text-muted">No hay órdenes registradas para este filtro.</p>
        </Card>
      ) : (
        <>
          {/* Tabla en escritorio */}
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-2 font-mono text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Orden</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Canal</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="transition-colors hover:bg-surface-2/60"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-fg">
                      <span className="num">#{order.number}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">
                      {new Date(order.placed_at).toLocaleString("es-MX")}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{CHANNEL_LABELS[order.channel] ?? order.channel}</Badge>
                    </td>
                    <td className="px-4 py-3 text-fg">
                      {order.customer_name || <span className="text-muted">Mostrador</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={ORDER_STATUS_TONES[order.status]}>
                          {ORDER_STATUS_LABELS[order.status]}
                        </Badge>
                        {order.needs_review ? (
                          <Badge tone="accent">
                            <AlertTriangle className="size-3" aria-hidden />
                            needs_review
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="num px-4 py-3 text-right font-semibold text-fg">
                      {formatMoney(order.total_cents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="md"
                        onClick={() => setSelectedOrder(order)}
                      >
                        <Eye className="size-4" aria-hidden />
                        Ver
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas en móvil */}
          <div className="space-y-3 md:hidden">
            {orders.map((order) => (
              <Card key={order.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-base font-semibold text-fg">
                      #<span className="num">{order.number}</span>
                    </p>
                    <p className="font-mono text-xs text-muted">
                      {new Date(order.placed_at).toLocaleString("es-MX")}
                    </p>
                  </div>
                  <p className="num text-lg font-semibold text-fg">
                    {formatMoney(order.total_cents)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={ORDER_STATUS_TONES[order.status]}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                  <Badge tone="neutral">{CHANNEL_LABELS[order.channel] ?? order.channel}</Badge>
                  {order.needs_review ? (
                    <Badge tone="accent">
                      <AlertTriangle className="size-3" aria-hidden />
                      needs_review
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-line pt-2">
                  <span className="text-xs text-muted">
                    {order.customer_name || "Mostrador"}
                  </span>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setSelectedOrder(order)}
                  >
                    <Eye className="size-4" aria-hidden />
                    Detalle
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Paginación prev/next con pila de cursores */}
          <div className="flex items-center justify-between border-t border-line pt-3">
            <Button
              variant="secondary"
              disabled={!pagination.hasPrev || ordersQuery.isFetching}
              onClick={pagination.prev}
            >
              <ChevronLeft className="size-4" aria-hidden />
              Anterior
            </Button>
            <span className="font-mono text-xs text-muted">
              Página <span className="num text-fg">{pagination.page}</span>
            </span>
            <Button
              variant="secondary"
              disabled={!pageInfo?.has_more || !pageInfo.next_cursor || ordersQuery.isFetching}
              onClick={() => pagination.next(pageInfo?.next_cursor)}
            >
              Siguiente
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        </>
      )}

      <OrderDetailDrawer
        orderId={selectedOrder?.id ?? null}
        summaryOrder={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />
    </section>
  );
}
