import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowUpRight,
  Package,
  ReceiptText,
  ShoppingBag,
  Store,
  WifiOff,
} from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/design/components/ui";
import { ApiError, NetworkError, api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { OfflineBadge } from "@/pwa/OfflineBadge";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";

interface TopProduct {
  product_id?: string;
  id?: string;
  name: string;
  sku?: string;
  qty_sold?: number;
  quantity?: number;
  revenue_cents?: number;
}

interface ReportSummary {
  orders_count: number;
  revenue_cents: number;
  avg_ticket_cents: number;
  top_products: TopProduct[];
}

type RangeKey = "today" | "7d" | "30d";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Hoy" },
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
];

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

  const isForbidden = summary.error instanceof ApiError && summary.error.status === 403;
  const isNetworkOffline = !online || summary.error instanceof NetworkError;

  const quickLinks = [
    {
      to: "/app/pos",
      title: "Caja POS",
      desc: "Cobro inmediato con respaldo local-first.",
      icon: ShoppingBag,
      tag: "Local-first",
    },
    {
      to: "/app/inventory",
      title: "Inventario",
      desc: `${outboxStats.products} productos en caché local.`,
      icon: Package,
      tag: "Stock",
    },
    {
      to: "/app/orders",
      title: "Órdenes",
      desc: "Mostrador, catálogo web y WhatsApp.",
      icon: ReceiptText,
      tag: "Flujo",
    },
    {
      to: "/app/concierge",
      title: "Concierge IA",
      desc: "Asistente operativo y atención al cliente.",
      icon: null,
      tag: "Señal",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            {user?.tenant?.business_type ?? "Comercio"} · Resumen operativo
          </p>
          <h1 className="font-display text-3xl leading-tight sm:text-4xl">
            {user?.tenant?.name ?? "Tu tienda"}
          </h1>
          <p className="text-sm text-muted">
            Hola, {user?.full_name ?? "equipo"}. Control de caja, ventas y canales en un vistazo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OfflineBadge />
          {slug ? (
            <Link
              to={`/s/${slug}`}
              viewTransition
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-accent"
            >
              <Store className="size-3.5 text-accent" aria-hidden />
              <span>/s/{slug}</span>
              <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
            </Link>
          ) : null}
        </div>
      </header>

      <section aria-labelledby="sales-summary-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sales-summary-heading" className="font-mono text-xs uppercase tracking-widest text-muted">
            Resumen de ventas
          </h2>
          <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Periodo de reporte">
            {RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setRange(item.key)}
                className={`min-h-9 rounded px-3 text-xs font-medium transition-colors ${
                  range === item.key ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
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
                    Los totales consolidados requieren conexión con el servidor. Tu caja POS sigue operando normal: tienes{" "}
                    <span className="num font-medium text-fg">{outboxStats.pending}</span>{" "}
                    {outboxStats.pending === 1 ? "orden pendiente" : "órdenes pendientes"} en cola local.
                  </p>
                </div>
              </div>
              <Link to="/app/pos" viewTransition>
                <Button variant="primary" size="md">
                  Ir a Caja POS
                </Button>
              </Link>
            </div>
          </Card>
        ) : isForbidden ? (
          <Card spotlight={false}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h3 className="text-base font-medium text-fg">Vista de mostrador</h3>
                <p className="text-sm text-muted">
                  Los reportes financieros están reservados para propietarios y gerentes. Puedes cobrar en caja y consultar órdenes.
                </p>
              </div>
              <Link to="/app/pos" viewTransition>
                <Button variant="primary" size="md">
                  Abrir Caja POS
                </Button>
              </Link>
            </div>
          </Card>
        ) : summary.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        ) : summary.isError ? (
          <Card spotlight={false} className="border-accent-strong/50">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted">
                No pudimos cargar el resumen de ventas en este momento.
              </p>
              <Button variant="secondary" size="md" onClick={() => void summary.refetch()}>
                Reintentar
              </Button>
            </div>
          </Card>
        ) : summary.data ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <p className="font-mono text-xs uppercase tracking-wider text-muted">Ingresos</p>
                <p className="num mt-2 text-3xl font-semibold text-fg">
                  {formatMoney(summary.data.revenue_cents, currency)}
                </p>
                <p className="mt-1 text-xs text-muted">Calculado por servidor</p>
              </Card>

              <Card>
                <p className="font-mono text-xs uppercase tracking-wider text-muted">Órdenes</p>
                <p className="num mt-2 text-3xl font-semibold text-fg">
                  {summary.data.orders_count.toLocaleString("es-MX")}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {outboxStats.pending > 0 ? `${outboxStats.pending} por sincronizar` : "Sincronización al día"}
                </p>
              </Card>

              <Card>
                <p className="font-mono text-xs uppercase tracking-wider text-muted">Ticket promedio</p>
                <p className="num mt-2 text-3xl font-semibold text-fg">
                  {formatMoney(summary.data.avg_ticket_cents, currency)}
                </p>
                <p className="mt-1 text-xs text-muted">Periodo seleccionado</p>
              </Card>
            </div>

            <Card spotlight={false}>
              <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                <h3 className="text-sm font-medium text-fg">Productos destacados</h3>
                <Badge tone="neutral">Top {summary.data.top_products.length}</Badge>
              </div>
              {summary.data.top_products.length === 0 ? (
                <p className="py-4 text-sm text-muted">
                  Aún no hay ventas registradas en este periodo. Realiza tu primer cobro desde Caja POS.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {summary.data.top_products.map((item, idx) => {
                    const qty = item.qty_sold ?? item.quantity ?? 0;
                    return (
                      <li
                        key={item.product_id ?? item.id ?? `${item.name}-${idx}`}
                        className="flex items-center justify-between gap-4 py-3 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-fg">{item.name}</p>
                          {item.sku ? <p className="font-mono text-xs text-muted">{item.sku}</p> : null}
                        </div>
                        <div className="flex items-center gap-4 text-right">
                          <span className="num text-xs text-muted">{qty} pzs</span>
                          {typeof item.revenue_cents === "number" ? (
                            <span className="num font-medium text-fg">
                              {formatMoney(item.revenue_cents, currency)}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="quick-access-heading" className="space-y-4">
        <h2 id="quick-access-heading" className="font-mono text-xs uppercase tracking-widest text-muted">
          Accesos rápidos
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} viewTransition className="block focus-visible:outline-none">
                <Card className="h-full transition-colors hover:border-muted">
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex size-10 items-center justify-center rounded-md border border-line bg-surface-2 text-fg">
                      {Icon ? <Icon className="size-4 text-accent" aria-hidden /> : <SignalWaveIcon />}
                    </span>
                    <Badge tone="neutral">{item.tag}</Badge>
                  </div>
                  <h3 className="mt-4 flex items-center justify-between text-base font-medium text-fg">
                    <span>{item.title}</span>
                    <ArrowUpRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                  </h3>
                  <p className="mt-1 text-sm text-muted">{item.desc}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
