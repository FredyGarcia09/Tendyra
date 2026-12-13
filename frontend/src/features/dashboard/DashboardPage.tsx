import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock3,
  Package,
  ReceiptText,
  ShoppingBag,
  Store,
  TrendingUp,
  WifiOff,
} from "lucide-react";
import { Badge, Button, buttonStyles, Card, Skeleton } from "@/design/components/ui";
import { ChannelBadge, OrderStatusBadge } from "@/features/shared/StatusBadge";
import { ApiError, NetworkError, api, type Paged } from "@/lib/api";
import { BUSINESS_TYPE_LABELS, useMe } from "@/lib/auth";
import { formatDateTime, formatLongDate, greetingForHour } from "@/lib/date";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { OfflineBadge } from "@/pwa/OfflineBadge";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";

interface SeriesPoint {
  label?: string;
  bucket?: string;
  date?: string;
  orders_count?: number;
  revenue_cents?: number;
}

interface TopProduct {
  product_id?: string;
  id?: string;
  name: string;
  sku?: string;
  qty_sold?: number;
  quantity?: number;
  revenue_cents?: number;
}

interface StatusCounts {
  pending?: number;
  confirmed?: number;
  preparing?: number;
  ready?: number;
  completed?: number;
  cancelled?: number;
}

interface ReportSummary {
  orders_count: number;
  revenue_cents?: number | null;
  avg_ticket_cents?: number | null;
  items_sold?: number;
  counts?: StatusCounts;
  low_stock_count?: number;
  out_of_stock_count?: number;
  estimated_wait_minutes?: number;
  series?: SeriesPoint[];
  top_products?: TopProduct[];
}

interface RecentOrder {
  id: string;
  number: number;
  channel: string;
  status: string;
  fulfillment_type?: string;
  total_cents: number;
  customer_name?: string | null;
  placed_at: string;
}

type RangeKey = "today" | "7d" | "30d";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Hoy" },
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
];

const FULFILLMENT_LABELS: Record<string, string> = {
  delivery: "Domicilio",
  pickup: "Recoger",
};

function computeWindow(range: RangeKey): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now);
  if (range === "today") {
    from.setHours(0, 0, 0, 0);
  } else if (range === "7d") {
    from.setDate(from.getDate() - 7);
  } else {
    from.setDate(from.getDate() - 30);
  }
  return { from: from.toISOString(), to: now.toISOString() };
}

function StatCard({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <Card className={accent ? "border-accent-strong/60" : undefined}>
      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <p className={`num mt-2 text-3xl font-semibold ${accent ? "text-accent" : "text-fg"}`}>{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}

function SignalWaveIcon() {
  return (
    <span className="inline-flex h-4 items-end gap-0.5" aria-hidden>
      <span className="h-2 w-0.5 rounded-full bg-accent" />
      <span className="h-4 w-0.5 rounded-full bg-accent" />
      <span className="h-2.5 w-0.5 rounded-full bg-accent" />
      <span className="h-3.5 w-0.5 rounded-full bg-accent" />
    </span>
  );
}

export default function DashboardPage() {
  const online = useOnlineStatus();
  const { data: user } = useMe();
  const [range, setRange] = useState<RangeKey>("today");

  const currency = user?.tenant?.currency ?? "MXN";
  const slug = user?.tenant?.slug;
  const isCashier = user?.role === "cashier";

  const { from, to } = useMemo(() => computeWindow(range), [range]);

  const outboxStats = useLiveQuery(
    async () => {
      const [pending, failed, products] = await Promise.all([
        db.outbox.where("status").equals("pending").count(),
        db.outbox.where("status").equals("failed").count(),
        db.products.count(),
      ]);
      return { pending, failed, products };
    },
    [],
    { pending: 0, failed: 0, products: 0 },
  );

  const summary = useQuery({
    queryKey: ["reports", "summary", range],
    queryFn: ({ signal }) => api.get<ReportSummary>("/reports/summary", { from, to }, signal),
    enabled: online,
    retry: (count, err) => {
      if (err instanceof ApiError && (err.status === 403 || err.status === 401)) return false;
      return count < 1;
    },
  });

  const recentOrders = useQuery({
    queryKey: ["orders", "recent", 5],
    queryFn: ({ signal }) => api.get<Paged<RecentOrder>>("/orders", { limit: 5 }, signal),
    enabled: online,
    retry: 1,
  });

  const isNetworkOffline = !online || summary.error instanceof NetworkError;
  const data = summary.data;
  const counts = data?.counts ?? {};
  const pendingCount = counts.pending ?? 0;
  const preparingCount = (counts.confirmed ?? 0) + (counts.preparing ?? 0);
  const readyCount = counts.ready ?? 0;
  const lowStockCount = (data?.low_stock_count ?? 0) + (data?.out_of_stock_count ?? 0);
  const waitMinutes = data?.estimated_wait_minutes ?? 0;

  const showFinancials = !isCashier && typeof data?.revenue_cents === "number";
  const series = data?.series ?? [];
  const maxSeriesRevenue = Math.max(1, ...series.map((point) => point.revenue_cents ?? 0));
  const topProducts = data?.top_products ?? [];
  const topMax = Math.max(1, ...topProducts.map((item) => item.qty_sold ?? item.quantity ?? 0));
  const ordersList = recentOrders.data?.data ?? [];

  const quickLinks = [
    {
      to: "/app/pos",
      title: "Caja POS",
      desc: "Cobro inmediato con respaldo local-first.",
      icon: ShoppingBag,
    },
    {
      to: "/app/orders",
      title: "Órdenes",
      desc: `${pendingCount} por aprobar · ${preparingCount} en proceso.`,
      icon: ReceiptText,
    },
    ...(!isCashier
      ? [
          {
            to: "/app/inventory",
            title: "Inventario",
            desc: `${outboxStats.products} en caché · ${lowStockCount} alerta${lowStockCount === 1 ? "" : "s"}.`,
            icon: Package,
          },
        ]
      : []),
    ...(slug
      ? [
          {
            to: `/s/${slug}`,
            title: "Catálogo público",
            desc: "La tienda que ve tu cliente ahora.",
            icon: Store,
          },
        ]
      : []),
    {
      to: "/app/concierge",
      title: "Concierge IA",
      desc: "Asistente operativo y atención.",
      icon: null,
    },
  ];

  const businessLabel = user?.tenant?.business_type
    ? (BUSINESS_TYPE_LABELS[user.tenant.business_type] ?? user.tenant.business_type)
    : "Comercio";

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
            {businessLabel} · Resumen operativo
          </p>
          <h1 className="font-display text-3xl leading-tight sm:text-4xl">
            {user?.tenant?.name ?? "Tu tienda"}
          </h1>
          <p className="text-sm text-muted">
            {greetingForHour()}, {user?.full_name ?? "equipo"}. {formatLongDate()}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{isCashier ? "Vista de caja" : "Vista completa"}</Badge>
          <OfflineBadge />
          {slug ? (
            <Link to={`/s/${slug}`} viewTransition className={buttonStyles("secondary", "md")}>
              <Store className="size-4 text-accent" aria-hidden />
              <span>Ver tienda</span>
              <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
            </Link>
          ) : null}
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
                  {pendingCount} {pendingCount === 1 ? "orden espera" : "órdenes esperan"} aprobación
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Al confirmar, la orden pasa a preparación y se actualiza el tiempo de espera del catálogo público.
                </p>
              </div>
            </div>
            <Link to="/app/orders" viewTransition className={buttonStyles("primary", "md", "shrink-0")}>
              <span>Revisar órdenes</span>
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </Card>
      ) : null}

      <section aria-labelledby="sales-summary-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sales-summary-heading" className="font-mono text-[10px] uppercase tracking-widest text-muted">
            {isCashier ? "Indicadores de operación" : "Indicadores de venta"}
          </h2>
          {!isCashier ? (
            <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Periodo de reporte">
              {RANGES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setRange(item.key)}
                  className={`min-h-10 rounded px-3 text-xs font-medium transition-colors ${
                    range === item.key ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {isNetworkOffline ? (
          <Card spotlight={false} className="border-accent-strong/60 bg-surface">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-accent-strong bg-surface-2 text-accent">
                  <WifiOff className="size-5" aria-hidden />
                </span>
                <div className="space-y-1">
                  <h3 className="text-base font-medium text-fg">Reportes en pausa sin conexión</h3>
                  <p className="text-sm text-muted">
                    Los indicadores consolidados requieren conexión con el servidor. Tu caja POS sigue operando normal: tienes{" "}
                    <span className="num font-medium text-fg">{outboxStats.pending}</span>{" "}
                    {outboxStats.pending === 1 ? "orden pendiente" : "órdenes pendientes"} en cola local.
                  </p>
                </div>
              </div>
              <Link to="/app/pos" viewTransition className={buttonStyles("primary", "md")}>
                Ir a Caja POS
              </Link>
            </div>
          </Card>
        ) : summary.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        ) : summary.isError ? (
          <Card spotlight={false} className="border-accent-strong/50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted">No pudimos cargar el resumen operativo en este momento.</p>
              <Button variant="secondary" size="md" onClick={() => void summary.refetch()}>
                Reintentar
              </Button>
            </div>
          </Card>
        ) : data ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {showFinancials && typeof data.revenue_cents === "number" ? (
                <>
                  <StatCard
                    label="Ingresos"
                    value={formatMoney(data.revenue_cents, currency)}
                    hint="Calculado por servidor"
                  />
                  <StatCard
                    label="Órdenes"
                    value={data.orders_count.toLocaleString("es-MX")}
                    hint={
                      typeof data.items_sold === "number"
                        ? `${data.items_sold.toLocaleString("es-MX")} piezas vendidas`
                        : outboxStats.pending > 0
                          ? `${outboxStats.pending} por sincronizar`
                          : "Sincronización al día"
                    }
                  />
                  <StatCard
                    label="Ticket promedio"
                    value={formatMoney(data.avg_ticket_cents ?? 0, currency)}
                    hint="Periodo seleccionado"
                  />
                  <StatCard
                    label="Por aprobar"
                    value={String(pendingCount)}
                    hint="Requieren confirmación"
                    accent={pendingCount > 0}
                  />
                </>
              ) : (
                <>
                  <StatCard
                    label="Órdenes"
                    value={data.orders_count.toLocaleString("es-MX")}
                    hint={
                      outboxStats.pending > 0 ? `${outboxStats.pending} por sincronizar` : "En el periodo actual"
                    }
                  />
                  <StatCard
                    label="Por aprobar"
                    value={String(pendingCount)}
                    hint="Esperan confirmación"
                    accent={pendingCount > 0}
                  />
                  <StatCard
                    label="En preparación"
                    value={String(preparingCount)}
                    hint="Confirmadas y en curso"
                  />
                  <StatCard
                    label="Listas"
                    value={String(readyCount)}
                    hint="Para entregar o recoger"
                  />
                </>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card spotlight={false} className="lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <h3 className="text-sm font-medium text-fg">
                      {showFinancials ? "Ritmo de ventas" : "Flujo de operación"}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      {showFinancials
                        ? "Ingresos acumulados por bloque del periodo."
                        : "Estado actual de la cola de órdenes."}
                    </p>
                  </div>
                  <Badge tone={pendingCount > 0 ? "warning" : "success"}>
                    {pendingCount > 0 ? `${pendingCount} por aprobar` : "Cola al día"}
                  </Badge>
                </div>

                {showFinancials ? (
                  series.length === 0 || (data.revenue_cents ?? 0) === 0 ? (
                    <div className="flex min-h-52 flex-col items-center justify-center gap-2 py-8 text-center">
                      <TrendingUp className="size-6 text-muted" aria-hidden />
                      <p className="text-sm text-muted">Aún no hay ventas registradas en este periodo.</p>
                      <Link to="/app/pos" viewTransition className={buttonStyles("secondary", "sm")}>
                        Abrir Caja POS
                      </Link>
                    </div>
                  ) : (
                    <div className="pt-5">
                      <div className="flex h-52 items-end gap-1.5 sm:gap-2">
                        {series.map((point, idx) => {
                          const label = point.label ?? point.bucket ?? point.date ?? String(idx + 1);
                          const rev = point.revenue_cents ?? 0;
                          const height = Math.max(3, Math.round((rev / maxSeriesRevenue) * 100));
                          return (
                            <div
                              key={`${label}-${idx}`}
                              className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                              title={`${label}: ${formatMoney(rev, currency)}`}
                            >
                              <div className="flex h-40 w-full items-end">
                                <div
                                  className="w-full rounded-t-sm bg-accent/75 transition-opacity hover:bg-accent"
                                  style={{ height: `${height}%` }}
                                  aria-label={`${label}: ${formatMoney(rev, currency)}`}
                                />
                              </div>
                              <span className="truncate font-mono text-[9px] text-muted">{label}</span>
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                        <span>Total del periodo</span>
                        <span className="num text-base font-semibold text-fg">
                          {formatMoney(data.revenue_cents ?? 0, currency)}
                        </span>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="grid gap-3 pt-5 sm:grid-cols-3">
                    {[
                      { label: "Por aprobar", value: pendingCount, tone: "text-accent" },
                      { label: "En preparación", value: preparingCount, tone: "text-fg" },
                      { label: "Listas", value: readyCount, tone: "text-fg" },
                    ].map((item) => (
                      <div key={item.label} className="rounded-md border border-line bg-surface-2 p-4">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-muted">{item.label}</p>
                        <p className={`num mt-2 text-3xl font-semibold ${item.tone}`}>{item.value}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card spotlight={false} className="flex flex-col">
                <div className="flex items-start justify-between border-b border-line pb-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-medium text-fg">
                      <Clock3 className="size-4 text-accent" aria-hidden />
                      Operación en vivo
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">Carga actual de la sucursal.</p>
                  </div>
                  <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
                </div>

                <div className="py-5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Espera estimada</p>
                  <p className="num mt-1 text-4xl font-semibold text-fg">
                    {waitMinutes > 0 ? (
                      <>
                        ~{waitMinutes}
                        <span className="ml-1 font-sans text-base font-normal text-muted">min</span>
                      </>
                    ) : (
                      <span className="text-2xl">Inmediata</span>
                    )}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {pendingCount + preparingCount}{" "}
                    {pendingCount + preparingCount === 1 ? "orden activa" : "órdenes activas"} en cola.
                  </p>
                </div>

                <div className="mt-auto space-y-2">
                  {[
                    { label: "Por aprobar", value: pendingCount },
                    { label: "En preparación", value: preparingCount },
                    { label: "Listas para entregar", value: readyCount },
                  ].map((item) => (
                    <Link
                      key={item.label}
                      to="/app/orders"
                      viewTransition
                      className="flex min-h-11 items-center justify-between rounded-md border border-line bg-surface-2 px-3 text-xs text-fg transition-colors hover:border-accent"
                    >
                      <span className="text-muted">{item.label}</span>
                      <span className="num font-medium">{item.value}</span>
                    </Link>
                  ))}

                  {lowStockCount > 0 ? (
                    isCashier ? (
                      <div className="flex min-h-11 items-center justify-between rounded-md border border-accent-strong/50 bg-surface-2 px-3 text-xs text-fg">
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <AlertTriangle className="size-3.5 text-accent" aria-hidden />
                          Stock bajo / agotado
                        </span>
                        <span className="num font-medium text-accent">{lowStockCount}</span>
                      </div>
                    ) : (
                      <Link
                        to="/app/inventory"
                        viewTransition
                        className="flex min-h-11 items-center justify-between rounded-md border border-accent-strong/50 bg-surface-2 px-3 text-xs text-fg transition-colors hover:border-accent"
                      >
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <AlertTriangle className="size-3.5 text-accent" aria-hidden />
                          Stock bajo / agotado
                        </span>
                        <span className="num font-medium text-accent">{lowStockCount}</span>
                      </Link>
                    )
                  ) : null}
                </div>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card spotlight={false}>
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <h3 className="text-sm font-medium text-fg">
                      {showFinancials ? "Productos más vendidos" : "Productos más solicitados"}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">Ranking por unidades vendidas</p>
                  </div>
                  <Badge tone="neutral">Top {topProducts.length}</Badge>
                </div>
                {topProducts.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted">
                    Aún no hay ventas registradas en este periodo. Realiza tu primer cobro desde Caja POS.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {topProducts.map((item, idx) => {
                      const qty = item.qty_sold ?? item.quantity ?? 0;
                      const pct = Math.max(4, Math.round((qty / topMax) * 100));
                      return (
                        <li key={item.product_id ?? item.id ?? `${item.name}-${idx}`} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-fg">
                                <span className="num mr-2 text-xs text-muted">{idx + 1}.</span>
                                {item.name}
                              </p>
                              {item.sku ? <p className="font-mono text-[10px] text-muted">{item.sku}</p> : null}
                            </div>
                            <div className="flex shrink-0 items-baseline gap-3">
                              <span className="num text-xs text-muted">{qty} pzs</span>
                              {showFinancials && typeof item.revenue_cents === "number" ? (
                                <span className="num font-medium text-fg">
                                  {formatMoney(item.revenue_cents, currency)}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-surface-2">
                            <div className="h-full rounded-full bg-accent/80" style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>

              <Card spotlight={false}>
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <h3 className="text-sm font-medium text-fg">Pedidos recientes</h3>
                    <p className="mt-0.5 text-xs text-muted">Actividad más reciente de la tienda.</p>
                  </div>
                  <Link
                    to="/app/orders"
                    viewTransition
                    className="inline-flex min-h-10 items-center gap-1 text-xs text-muted transition-colors hover:text-fg"
                  >
                    <span>Ver todos</span>
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                </div>

                {recentOrders.isLoading ? (
                  <div className="space-y-3 py-4">
                    <Skeleton className="h-12" />
                    <Skeleton className="h-12" />
                    <Skeleton className="h-12" />
                  </div>
                ) : recentOrders.isError ? (
                  <p className="py-8 text-center text-sm text-muted">No pudimos cargar las órdenes recientes.</p>
                ) : ordersList.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted">No hay órdenes registradas todavía.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {ordersList.map((order) => (
                      <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`size-2 shrink-0 rounded-full ${
                              order.status === "pending" ? "animate-pulse-soft bg-accent" : "bg-graphite-500"
                            }`}
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-fg">
                              #{order.number} · {order.customer_name || "Cliente mostrador"}
                            </p>
                            <p className="font-mono text-[10px] text-muted">
                              {formatDateTime(order.placed_at)}
                              {order.fulfillment_type
                                ? ` · ${FULFILLMENT_LABELS[order.fulfillment_type] ?? order.fulfillment_type}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <ChannelBadge channel={order.channel} />
                          <OrderStatusBadge status={order.status} />
                          {!isCashier ? (
                            <span className="num min-w-20 text-right text-sm font-medium text-fg">
                              {formatMoney(order.total_cents, currency)}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="quick-access-heading" className="space-y-4">
        <h2 id="quick-access-heading" className="font-mono text-[10px] uppercase tracking-widest text-muted">
          Accesos rápidos
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} viewTransition className="block focus-visible:outline-none">
                <Card className="h-full p-4 transition-colors hover:border-muted">
                  <span className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-surface-2 text-fg">
                    {Icon ? <Icon className="size-4 text-accent" aria-hidden /> : <SignalWaveIcon />}
                  </span>
                  <h3 className="mt-3 flex items-center justify-between gap-2 text-sm font-medium text-fg">
                    <span>{item.title}</span>
                    <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{item.desc}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {isCashier ? (
        <p className="rounded-md border border-line bg-surface-2 px-4 py-3 text-xs leading-relaxed text-muted">
          Estás operando con el rol de cajero. Los montos financieros e ingresos consolidados están reservados para
          propietarios, administradores y gerentes.
        </p>
      ) : null}
    </div>
  );
}
