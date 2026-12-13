import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  ChefHat,
  Clock3,
  Package,
  ReceiptText,
  ShoppingBag,
  Store,
  TrendingUp,
} from "lucide-react";
import { Badge, buttonStyles, Card } from "@/design/components/ui";
import { useDemoStore } from "@/data/store";
import type { Order } from "@/data/types";
import { DELIVERY_LABELS } from "@/data/types";
import { formatDateTime, formatLongDate, greetingForHour } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import {
  getBusinessMetrics,
  RANGE_LABELS,
  type RangeKey,
} from "@/lib/metrics";
import { ChannelBadge, OrderStatusBadge } from "@/features/shared/StatusBadge";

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
      <p className={`num mt-2 text-3xl font-semibold ${accent ? "text-accent" : "text-fg"}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}

function RecentOrderRow({ order }: { order: Order }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={`size-2 shrink-0 rounded-full ${
            order.status === "pendiente" ? "animate-pulse-soft bg-accent" : "bg-graphite-500"
          }`}
          aria-hidden
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-fg">
            #{order.number} · {order.customerName}
          </p>
          <p className="font-mono text-[10px] text-muted">
            {formatDateTime(order.createdAt)} · {DELIVERY_LABELS[order.deliveryType]}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <ChannelBadge channel={order.channel} />
        <OrderStatusBadge status={order.status} />
        <span className="num min-w-20 text-right text-sm font-medium text-fg">
          {formatMoney(order.totalCents)}
        </span>
      </div>
    </li>
  );
}

export default function DashboardPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const state = useDemoStore();
  const [range, setRange] = useState<RangeKey>("hoy");

  const business = state.businesses.find((item) => item.slug === slug);
  const role =
    state.session?.businessSlug === slug ? state.session.role : "propietario";
  const showFinancials = role !== "cajero";

  const metrics = useMemo(
    () =>
      business
        ? getBusinessMetrics(business, state.products, state.orders, range)
        : null,
    [business, state.products, state.orders, range],
  );

  const products = useMemo(
    () => state.products.filter((product) => product.businessSlug === slug),
    [state.products, slug],
  );

  const businessOrders = useMemo(
    () =>
      state.orders
        .filter((order) => order.businessSlug === slug)
        .slice()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [state.orders, slug],
  );

  if (!business || !metrics) return null;

  const staffName = business.staff[role];
  const maxSeries = Math.max(1, ...metrics.series.map((point) => point.revenueCents));
  const topMax = Math.max(1, ...metrics.topProducts.map((item) => item.quantity));
  const currentPending = businessOrders.filter((order) => order.status === "pendiente").length;
  const lowStock = products.filter(
    (product) =>
      product.available && product.trackStock && product.stock <= product.lowStockThreshold,
  );

  const quickLinks = [
    {
      to: `/panel/${slug}/caja`,
      title: "Caja POS",
      description: "Cobra y ajusta existencias al instante.",
      icon: ShoppingBag,
    },
    {
      to: `/panel/${slug}/ordenes`,
      title: "Órdenes",
      description: `${currentPending} por aprobar · ${metrics.preparingCount} en cocina.`,
      icon: ReceiptText,
    },
    {
      to: `/panel/${slug}/inventario`,
      title: "Inventario",
      description: `${products.length} productos · ${lowStock.length} con existencia baja.`,
      icon: Package,
    },
    {
      to: `/s/${slug}`,
      title: "Catálogo público",
      description: "La tienda que ve tu cliente en este momento.",
      icon: Store,
    },
    {
      to: `/panel/${slug}/concierge`,
      title: "Concierge",
      description: "Consulta la operación y los pedidos.",
      icon: null,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
            {business.businessType} · Resumen operativo
          </p>
          <h1 className="font-display text-3xl leading-tight sm:text-4xl">{business.name}</h1>
          <p className="text-sm text-muted">
            {greetingForHour()}, {staffName}. {formatLongDate()}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{role === "cajero" ? "Vista de caja" : "Vista completa"}</Badge>
          <Link to={`/s/${slug}`} className={buttonStyles("secondary", "md")}>
            <Store className="size-4 text-accent" aria-hidden />
            Ver tienda
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      {currentPending > 0 ? (
        <Card spotlight={false} className="border-accent-strong/60 bg-surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-accent-strong bg-surface-2">
                <AlertTriangle className="size-5 text-accent" aria-hidden />
              </span>
              <div>
                <p className="text-base font-medium text-fg">
                  {currentPending} pedido{currentPending === 1 ? "" : "s"} espera
                  {currentPending === 1 ? "" : "n"} aprobación
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  Al aprobar, el pedido pasa a preparación, se descuenta inventario y esta
                  pantalla se actualiza.
                </p>
              </div>
            </div>
            <Link
              to={`/panel/${slug}/ordenes?filtro=pendiente`}
              className={buttonStyles("primary", "md", "shrink-0")}
            >
              Revisar pedidos
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </Card>
      ) : null}

      <section aria-labelledby="metrics-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="metrics-heading"
            className="font-mono text-[10px] uppercase tracking-widest text-muted"
          >
            {showFinancials ? "Indicadores de venta" : "Indicadores de operación"}
          </h2>
          {showFinancials ? (
            <div
              className="inline-flex rounded-md border border-line bg-surface p-0.5"
              role="group"
              aria-label="Periodo del reporte"
            >
              {(Object.keys(RANGE_LABELS) as RangeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRange(key)}
                  className={`min-h-11 rounded px-3 text-xs font-medium transition-colors ${
                    range === key ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
                  }`}
                >
                  {RANGE_LABELS[key]}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {showFinancials ? (
            <>
              <StatCard
                label="Ventas aprobadas"
                value={formatMoney(metrics.revenueCents)}
                hint={`${metrics.paidOrders} pedido${metrics.paidOrders === 1 ? "" : "s"} en ${RANGE_LABELS[range].toLowerCase()}`}
              />
              <StatCard
                label="Pedidos"
                value={String(metrics.orderCount)}
                hint={`${metrics.itemsSold} piezas vendidas`}
              />
              <StatCard
                label="Ticket promedio"
                value={formatMoney(metrics.avgTicketCents)}
                hint="Calculado con pedidos aprobados"
              />
              <StatCard
                label="Por aprobar"
                value={String(metrics.pendingCount)}
                hint="Requieren confirmación humana"
                accent={metrics.pendingCount > 0}
              />
            </>
          ) : (
            <>
              <StatCard
                label="Pedidos activos"
                value={String(metrics.orderCount)}
                hint="Hoy, sin cancelaciones"
              />
              <StatCard
                label="Por aprobar"
                value={String(metrics.pendingCount)}
                hint="Esperan confirmación"
                accent={metrics.pendingCount > 0}
              />
              <StatCard
                label="En preparación"
                value={String(metrics.preparingCount)}
                hint="En cocina en este momento"
              />
              <StatCard
                label="Listos"
                value={String(metrics.readyCount)}
                hint="Para entregar o recoger"
              />
            </>
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card spotlight={false} className="lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-sm font-medium text-fg">
                {showFinancials ? "Ritmo de ventas" : "Flujo de cocina"}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {showFinancials
                  ? range === "hoy"
                    ? "Pedidos aprobados por bloque de dos horas."
                    : range === "7d"
                      ? "Pedidos aprobados por día."
                      : "Pedidos aprobados por periodo de cinco días."
                  : "Cómo se mueve la operación en este momento."}
              </p>
            </div>
            <Badge tone={currentPending > 0 ? "warning" : "success"}>
              {currentPending > 0 ? `${currentPending} por aprobar` : "Cola al día"}
            </Badge>
          </div>

          {showFinancials ? (
            metrics.revenueCents === 0 ? (
              <div className="flex min-h-52 flex-col items-center justify-center gap-2 py-8 text-center">
                <TrendingUp className="size-6 text-muted" aria-hidden />
                <p className="text-sm text-muted">
                  Aún no hay ventas aprobadas en este periodo.
                </p>
                <Link
                  to={`/panel/${slug}/caja`}
                  className={buttonStyles("secondary", "sm")}
                >
                  Abrir Caja POS
                </Link>
              </div>
            ) : (
              <div className="pt-5">
                <div className="flex h-52 items-end gap-1.5 sm:gap-2">
                  {metrics.series.map((point) => {
                    const height = Math.max(3, Math.round((point.revenueCents / maxSeries) * 100));
                    return (
                      <div
                        key={point.label}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                        title={`${point.label}: ${formatMoney(point.revenueCents)}`}
                      >
                        <div className="flex h-40 w-full items-end">
                          <div
                            className="w-full rounded-t-sm bg-accent/75 hover:bg-accent"
                            style={{ height: `${height}%` }}
                            aria-label={`${point.label}: ${formatMoney(point.revenueCents)}`}
                          />
                        </div>
                        <span className="font-mono text-[9px] text-muted">{point.label}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
                  <span>Total del periodo</span>
                  <span className="num text-base font-semibold text-fg">
                    {formatMoney(metrics.revenueCents)}
                  </span>
                </div>
              </div>
            )
          ) : (
            <div className="grid gap-3 pt-5 sm:grid-cols-3">
              {[
                { label: "Por aprobar", value: metrics.pendingCount, tone: "text-accent" },
                { label: "En cocina", value: metrics.preparingCount, tone: "text-fg" },
                { label: "Listos", value: metrics.readyCount, tone: "text-fg" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-md border border-line bg-surface-2 p-4"
                >
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                    {item.label}
                  </p>
                  <p className={`num mt-2 text-3xl font-semibold ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card spotlight={false} className="flex flex-col">
          <div className="flex items-start justify-between border-b border-line pb-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-medium text-fg">
                <ChefHat className="size-4 text-accent" aria-hidden />
                Cocina en vivo
              </h2>
              <p className="mt-0.5 text-xs text-muted">Carga actual de la sucursal.</p>
            </div>
            <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
          </div>

          <div className="py-5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
              Espera estimada
            </p>
            <p className="num mt-1 text-4xl font-semibold text-fg">
              {metrics.wait.min}
              <span className="text-xl text-muted">–{metrics.wait.max}</span>
              <span className="ml-1 font-sans text-base font-normal text-muted">min</span>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {metrics.wait.activeCount} pedido{metrics.wait.activeCount === 1 ? "" : "s"} activo
              {metrics.wait.activeCount === 1 ? "" : "s"} entre pendientes y cocina.
            </p>
          </div>

          <div className="mt-auto space-y-2">
            {[
              { label: "Por aprobar", value: metrics.pendingCount, href: "?filtro=pendiente" },
              { label: "En preparación", value: metrics.preparingCount, href: "?filtro=en_preparacion" },
              { label: "Listos para entregar", value: metrics.readyCount, href: "?filtro=lista" },
            ].map((item) => (
              <Link
                key={item.label}
                to={`/panel/${slug}/ordenes${item.href}`}
                className="flex min-h-11 items-center justify-between rounded-md border border-line bg-surface-2 px-3 text-xs text-fg transition-colors hover:border-accent"
              >
                <span className="text-muted">{item.label}</span>
                <span className="num font-medium">{item.value}</span>
              </Link>
            ))}
            {lowStock.length > 0 ? (
              <Link
                to={`/panel/${slug}/inventario`}
                className="flex min-h-11 items-center justify-between rounded-md border border-accent-strong/50 bg-surface-2 px-3 text-xs text-fg transition-colors hover:border-accent"
              >
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <AlertTriangle className="size-3.5 text-accent" aria-hidden />
                  Existencia baja
                </span>
                <span className="num font-medium text-accent">{lowStock.length}</span>
              </Link>
            ) : null}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card spotlight={false}>
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <h2 className="text-sm font-medium text-fg">
                {showFinancials ? "Productos más vendidos" : "Más pedidos hoy"}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {showFinancials ? RANGE_LABELS[range] : "Unidades en pedidos activos y entregados"}
              </p>
            </div>
            <Badge tone="neutral">Top {Math.max(1, metrics.topProducts.length)}</Badge>
          </div>
          {metrics.topProducts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              Aún no hay ventas suficientes para este ranking.
            </p>
          ) : (
            <ul className="mt-2 space-y-3">
              {metrics.topProducts.map((item, index) => (
                <li key={`${item.productId}-${index}`} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate text-sm text-fg">
                      <span className="num mr-2 text-xs text-muted">{index + 1}.</span>
                      {item.name}
                    </p>
                    <div className="flex shrink-0 items-baseline gap-2">
                      <span className="num text-xs text-muted">{item.quantity} pzs</span>
                      {showFinancials ? (
                        <span className="num text-sm font-medium text-fg">
                          {formatMoney(item.revenueCents)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full bg-accent/80"
                      style={{ width: `${Math.max(4, (item.quantity / topMax) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card spotlight={false}>
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div>
              <h2 className="text-sm font-medium text-fg">Pedidos recientes</h2>
              <p className="mt-0.5 text-xs text-muted">La actividad más reciente de la tienda.</p>
            </div>
            <Link
              to={`/panel/${slug}/ordenes`}
              className="inline-flex min-h-11 items-center gap-1 text-xs text-muted hover:text-fg"
            >
              Ver todos
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          {businessOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No hay pedidos todavía.</p>
          ) : (
            <ul className="divide-y divide-line">
              {businessOrders.slice(0, 5).map((order) => (
                <RecentOrderRow key={order.id} order={order} />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section aria-labelledby="quick-links-heading" className="space-y-3">
        <h2
          id="quick-links-heading"
          className="font-mono text-[10px] uppercase tracking-widest text-muted"
        >
          Accesos rápidos
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className="block">
                <Card className="h-full p-4 transition-colors hover:border-muted">
                  <span className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-surface-2">
                    {Icon ? (
                      <Icon className="size-4 text-accent" aria-hidden />
                    ) : (
                      <Clock3 className="size-4 text-accent" aria-hidden />
                    )}
                  </span>
                  <h3 className="mt-3 flex items-center justify-between gap-2 text-sm font-medium text-fg">
                    {item.title}
                    <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{item.description}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {!showFinancials ? (
        <p className="rounded-md border border-line bg-surface-2 px-4 py-3 text-xs leading-relaxed text-muted">
          Estás viendo la operación con el rol de cajero. Las cifras financieras están disponibles
          para propietario y encargado; puedes cambiar de rol desde el menú lateral.
        </p>
      ) : null}
    </div>
  );
}
