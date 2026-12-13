import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, Search } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { ChannelBadge, OrderStatusBadge } from "@/features/shared/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { useCursorPagination } from "@/lib/useCursorPagination";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import {
  ORDER_STATUS_OPTIONS,
  type Order,
  type OrderStatus,
  type OrderStatusCounts,
  type OrdersPagedResponse,
} from "./types";

const PAGE_LIMIT = 20;
const STATUS_KEYS: OrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "completed",
  "cancelled",
];

function getTabCount(
  counts: OrderStatusCounts | undefined,
  status: "" | OrderStatus,
): number | undefined {
  if (!counts) return undefined;
  if (status === "") {
    if (typeof counts.all === "number") return counts.all;
    if (typeof counts.total === "number") return counts.total;
    let sum = 0;
    let hasAny = false;
    for (const key of STATUS_KEYS) {
      const val = counts[key];
      if (typeof val === "number") {
        sum += val;
        hasAny = true;
      }
    }
    return hasAny ? sum : undefined;
  }
  const val = counts[status];
  return typeof val === "number" ? val : undefined;
}

function getItemCount(order: Order): number | null {
  if (!order.items || order.items.length === 0) return null;
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

export default function OrdersPage() {
  const [statusFilter, setStatusFilter] = useState<"" | OrderStatus>("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const pagination = useCursorPagination();
  const resetPagination = pagination.reset;

  useEffect(() => {
    const next = searchInput.trim();
    if (next === debouncedQ) return;
    const timer = window.setTimeout(() => {
      setDebouncedQ(next);
      resetPagination();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedQ, resetPagination]);

  const ordersQuery = useQuery({
    queryKey: [
      "orders",
      { cursor: pagination.cursor, status: statusFilter, q: debouncedQ, limit: PAGE_LIMIT },
    ],
    queryFn: ({ signal }) =>
      api.get<OrdersPagedResponse>(
        "/orders",
        {
          cursor: pagination.cursor,
          limit: PAGE_LIMIT,
          status: statusFilter || undefined,
          q: debouncedQ || undefined,
        },
        signal,
      ),
  });

  const orders = ordersQuery.data?.data ?? [];
  const pageInfo = ordersQuery.data?.page;
  const counts = ordersQuery.data?.counts;
  const totalCount = getTabCount(counts, "");
  const pendingCount =
    typeof counts?.pending === "number"
      ? counts.pending
      : orders.filter((order) => order.status === "pending").length;

  function handleStatusFilter(next: "" | OrderStatus) {
    setStatusFilter(next);
    pagination.reset();
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Órdenes</p>
          <h1 className="font-display text-3xl text-fg">Pedidos y mostrador</h1>
          <p className="mt-1 text-xs text-muted">
            Catálogo, Concierge y caja en una sola cola.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={pendingCount > 0 ? "warning" : "success"}>
            <span
              className={cn(
                "size-1.5 rounded-full",
                pendingCount > 0 ? "animate-pulse-soft bg-accent" : "bg-muted",
              )}
              aria-hidden
            />
            {pendingCount > 0 ? `${pendingCount} por aprobar` : "Cola al día"}
          </Badge>
          {totalCount !== undefined ? (
            <Badge tone="neutral">
              <span className="num">{totalCount}</span> pedidos
            </Badge>
          ) : null}
          <span className="font-mono text-xs text-muted">
            Página <span className="num text-fg">{pagination.page}</span>
          </span>
        </div>
      </header>

      {pendingCount > 0 ? (
        <Card spotlight={false} className="border-accent-strong/60 bg-surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-accent-strong bg-surface-2">
                <AlertTriangle className="size-5 text-accent" aria-hidden />
              </span>
              <div>
                <p className="text-base font-medium text-fg">
                  {pendingCount === 1
                    ? "Hay un pedido nuevo esperando aprobación"
                    : `Hay ${pendingCount} pedidos nuevos esperando aprobación`}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Los pedidos del catálogo y del Concierge llegan aquí en estado pendiente. Revísalos
                  antes de que pasen a preparación.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => handleStatusFilter("pending")}
              className="shrink-0"
            >
              Revisar pendientes
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Búsqueda textual */}
      <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <label htmlFor="orders-search" className="sr-only">
            Buscar pedidos
          </label>
          <input
            id="orders-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por número, cliente o teléfono…"
            className="min-h-11 w-full rounded-md border border-line bg-surface-2 pr-3 pl-9 text-sm text-fg placeholder:text-muted/60 focus:border-accent"
          />
        </div>
        <p className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted">
          <span className="num">{orders.length}</span> en página
        </p>
      </div>

      {/* Filtro por estado con contadores */}
      <div
        className="scrollbar-none flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filtrar órdenes por estado"
      >
        {ORDER_STATUS_OPTIONS.map((opt) => {
          const active = statusFilter === opt.value;
          const tabCount = getTabCount(counts, opt.value);
          return (
            <button
              key={opt.value || "all"}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleStatusFilter(opt.value)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              {opt.label}
              {tabCount !== undefined ? (
                <span
                  className={cn(
                    "num rounded-full px-1.5 py-0.5 text-[10px]",
                    active ? "bg-on-accent/15" : "bg-surface-2",
                  )}
                >
                  {tabCount}
                </span>
              ) : null}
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
          <p className="text-sm text-muted">
            {debouncedQ
              ? "Sin órdenes que coincidan con tu búsqueda."
              : "No hay órdenes registradas para este filtro."}
          </p>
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
                {orders.map((order) => {
                  const count = getItemCount(order);
                  return (
                    <tr
                      key={order.id}
                      className={cn(
                        "transition-colors hover:bg-surface-2/60",
                        order.status === "pending" && "border-l-2 border-l-accent bg-accent/[0.03]",
                      )}
                    >
                      <td className="px-4 py-3 font-mono font-medium text-fg">
                        <p className="num">#{order.number}</p>
                        {count !== null ? (
                          <p className="text-[10px] font-normal text-muted">
                            {count} artículo{count === 1 ? "" : "s"}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted">
                        {formatDateTime(order.placed_at)}
                      </td>
                      <td className="px-4 py-3">
                        <ChannelBadge channel={order.channel} />
                      </td>
                      <td className="px-4 py-3 text-fg">
                        <p className="max-w-40 truncate">
                          {order.customer_name || <span className="text-muted">Mostrador</span>}
                        </p>
                        {order.customer_phone ? (
                          <p className="font-mono text-[10px] text-muted">{order.customer_phone}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <OrderStatusBadge status={order.status} />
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
                          aria-label={`Ver pedido ${order.number}`}
                        >
                          <Eye className="size-4" aria-hidden />
                          Ver
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tarjetas en móvil */}
          <div className="space-y-3 md:hidden">
            {orders.map((order) => {
              const count = getItemCount(order);
              return (
                <Card key={order.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-base font-semibold text-fg">
                        #<span className="num">{order.number}</span>
                      </p>
                      <p className="font-mono text-xs text-muted">
                        {formatDateTime(order.placed_at)}
                      </p>
                    </div>
                    <p className="num text-lg font-semibold text-fg">
                      {formatMoney(order.total_cents)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <OrderStatusBadge status={order.status} />
                    <ChannelBadge channel={order.channel} />
                    {count !== null ? (
                      <Badge tone="neutral">
                        {count} artículo{count === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                    {order.needs_review ? (
                      <Badge tone="accent">
                        <AlertTriangle className="size-3" aria-hidden />
                        needs_review
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-muted">
                        {order.customer_name || "Mostrador"}
                      </p>
                      {order.customer_phone ? (
                        <p className="font-mono text-[10px] text-muted">{order.customer_phone}</p>
                      ) : null}
                    </div>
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
              );
            })}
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
