import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { AlertTriangle, Eye, Search } from "lucide-react";
import { Badge, Button, Card } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { useDemoStore } from "@/data/store";
import type { Order, OrderStatus } from "@/data/types";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { ChannelBadge, OrderStatusBadge } from "@/features/shared/StatusBadge";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

type FilterValue = "" | OrderStatus;

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: "", label: "Todas" },
  { value: "pendiente", label: "Pendientes" },
  { value: "en_preparacion", label: "En preparación" },
  { value: "lista", label: "Listas" },
  { value: "entregada", label: "Entregadas" },
  { value: "cancelada", label: "Canceladas" },
];

function isFilterValue(value: string | null): value is FilterValue {
  return (
    value === "" ||
    value === "pendiente" ||
    value === "en_preparacion" ||
    value === "lista" ||
    value === "entregada" ||
    value === "cancelada"
  );
}

function itemCount(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

export default function OrdersPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const state = useDemoStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawFilter = searchParams.get("filtro");
  const filter: FilterValue = isFilterValue(rawFilter) ? rawFilter : "";
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const business = state.businesses.find((item) => item.slug === slug);
  const orders = useMemo(
    () =>
      state.orders
        .filter((order) => order.businessSlug === slug)
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [state.orders, slug],
  );

  if (!business) return null;

  const pending = orders.filter((order) => order.status === "pendiente");
  const query = search.trim().toLowerCase();
  const filtered = orders.filter((order) => {
    if (filter && order.status !== filter) return false;
    if (!query) return true;
    const haystack = [
      String(order.number),
      order.customerName,
      order.customerPhone,
      order.address ?? "",
      ...order.items.map((item) => item.name),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  function changeFilter(next: FilterValue) {
    setSearchParams(next ? { filtro: next } : {});
  }

  const counts = {
    "": orders.length,
    pendiente: pending.length,
    en_preparacion: orders.filter((order) => order.status === "en_preparacion").length,
    lista: orders.filter((order) => order.status === "lista").length,
    entregada: orders.filter((order) => order.status === "entregada").length,
    cancelada: orders.filter((order) => order.status === "cancelada").length,
  } satisfies Record<FilterValue, number>;

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Órdenes</p>
          <h1 className="font-display text-3xl text-fg">Pedidos y mostrador</h1>
          <p className="mt-1 text-xs text-muted">
            {business.shortName} · catálogo, Concierge y caja en una sola cola.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={pending.length > 0 ? "warning" : "success"}>
            <span
              className={cn(
                "size-1.5 rounded-full",
                pending.length > 0 ? "animate-pulse-soft bg-accent" : "bg-graphite-400",
              )}
              aria-hidden
            />
            {pending.length > 0 ? `${pending.length} por aprobar` : "Cola al día"}
          </Badge>
          <Badge tone="neutral">{orders.length} pedidos</Badge>
        </div>
      </header>

      {pending.length > 0 ? (
        <Card spotlight={false} className="border-accent-strong/60 bg-surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-accent-strong bg-surface-2">
                <AlertTriangle className="size-5 text-accent" aria-hidden />
              </span>
              <div>
                <p className="text-base font-medium text-fg">
                  {pending.length === 1
                    ? "Hay un pedido nuevo esperando aprobación"
                    : `Hay ${pending.length} pedidos nuevos esperando aprobación`}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Los pedidos del catálogo y del Concierge llegan aquí en estado pendiente. Revísalos
                  antes de que pasen a cocina.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => changeFilter("pendiente")}
              className="shrink-0"
            >
              Ver pendientes
            </Button>
          </div>
        </Card>
      ) : null}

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
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por número, cliente, teléfono o producto…"
            className="min-h-11 w-full rounded-md border border-line bg-surface-2 pr-3 pl-9 text-sm text-fg placeholder:text-muted/60 focus:border-accent"
          />
        </div>
        <p className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted">
          {filtered.length} resultados
        </p>
      </div>

      <div
        className="scrollbar-none flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Filtrar órdenes por estado"
      >
        {FILTERS.map((item) => {
          const active = filter === item.value;
          const count = counts[item.value];
          return (
            <button
              key={item.value || "all"}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeFilter(item.value)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition-colors",
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "num rounded-full px-1.5 py-0.5 text-[10px]",
                  active ? "bg-on-accent/15" : "bg-surface-2",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <Card spotlight={false} className="py-14 text-center">
          <p className="font-display text-2xl text-fg">
            {query ? "Sin resultados" : "No hay pedidos en este estado"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {query
              ? "Prueba con otro número de pedido, nombre o teléfono."
              : "Los pedidos nuevos aparecerán aquí en cuanto se registren."}
          </p>
        </Card>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Pedido</th>
                  <th className="px-4 py-3">Hora</th>
                  <th className="px-4 py-3">Canal</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className={cn(
                      "transition-colors hover:bg-surface-2/60",
                      order.status === "pendiente" && "border-l-2 border-l-accent bg-accent/[0.03]",
                    )}
                  >
                    <td className="px-4 py-3">
                      <p className="num font-mono font-medium text-fg">#{order.number}</p>
                      <p className="text-[10px] text-muted">{itemCount(order)} artículos</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted">
                      {formatDateTime(order.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <ChannelBadge channel={order.channel} />
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-40 truncate text-fg">{order.customerName}</p>
                      {order.customerPhone ? (
                        <p className="font-mono text-[10px] text-muted">{order.customerPhone}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="num px-4 py-3 text-right font-semibold text-fg">
                      {formatMoney(order.totalCents)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="md"
                        onClick={() => setSelectedId(order.id)}
                        aria-label={`Ver pedido ${order.number}`}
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

          <div className="space-y-2.5 md:hidden">
            {filtered.map((order) => (
              <Card key={order.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="num font-mono text-base font-semibold text-fg">
                      #{order.number}
                    </p>
                    <p className="font-mono text-[10px] text-muted">
                      {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <p className="num text-lg font-semibold text-fg">
                    {formatMoney(order.totalCents)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <OrderStatusBadge status={order.status} />
                  <ChannelBadge channel={order.channel} />
                  <Badge tone="neutral">{itemCount(order)} artículos</Badge>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs text-fg">{order.customerName}</p>
                    {order.customerPhone ? (
                      <p className="font-mono text-[10px] text-muted">{order.customerPhone}</p>
                    ) : null}
                  </div>
                  <Button variant="secondary" size="md" onClick={() => setSelectedId(order.id)}>
                    <Eye className="size-4" aria-hidden />
                    Detalle
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <p className="rounded-md border border-line bg-surface-2 px-4 py-3 text-xs leading-relaxed text-muted">
        Aprobar un pedido lo pasa a preparación y descuenta inventario. Si cancelas antes de
        entregarlo, las existencias se restituyen. El estado queda disponible para el cliente en el
        Concierge.
      </p>

      <OrderDetailDrawer orderId={selectedId} onClose={() => setSelectedId(null)} />
    </section>
  );
}
