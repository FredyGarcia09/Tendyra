import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, WifiOff } from "lucide-react";
import { Link, useInRouterContext } from "react-router";
import { cn } from "@/design/cn";
import { Badge, Card, Skeleton } from "@/design/components/ui";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";
import { ConciergeChat } from "./ConciergeChat";
import { SignalWave } from "./SignalWave";
import type { ReportsSummary } from "./types";

function SafeAppLink({
  to,
  className,
  children,
}: {
  to: string;
  className?: string;
  children: React.ReactNode;
}) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return (
      <Link to={to} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={to} className={className}>
      {children}
    </a>
  );
}

export default function ConciergePage() {
  const online = useOnlineStatus();
  const { data: user } = useMe();

  const summaryQuery = useQuery({
    queryKey: ["reports", "summary", "concierge-sidebar"],
    queryFn: ({ signal }) => api.get<ReportsSummary>("/reports/summary", undefined, signal),
    enabled: online,
    refetchInterval: 30_000,
    staleTime: 20_000,
    retry: false,
  });

  const summary = summaryQuery.data;
  const isCashier = user?.role === "cashier";
  const showFinancials = !isCashier && typeof summary?.revenue_cents === "number";
  const currency = user?.tenant?.currency ?? "MXN";
  const storeShortName = user?.tenant?.settings?.short_name || user?.tenant?.name || "tu sucursal";

  const pendingCount = summary?.counts?.pending ?? 0;
  const preparingCount = summary?.counts?.preparing ?? 0;
  const readyCount = summary?.counts?.ready ?? 0;
  const estimatedWaitMinutes = summary?.estimated_wait_minutes ?? 15;
  const lowStockCount = summary?.low_stock_count ?? 0;
  const outOfStockCount = summary?.out_of_stock_count ?? 0;
  const ordersCount = summary?.orders_count ?? 0;
  const itemsSold = summary?.items_sold ?? 0;
  const topProducts = summary?.top_products ?? [];

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-10">
      <header className="space-y-3 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <SignalWave size="md" />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Concierge IA</p>
            <h1 className="font-display text-3xl text-fg sm:text-4xl">Asistente operativo</h1>
          </div>
        </div>
        <div className="relative h-px w-full overflow-hidden bg-line" aria-hidden>
          <span className="animate-signal block h-full w-1/3 bg-accent" />
        </div>
        <p className="max-w-2xl text-sm text-muted">
          Consulta pedidos, existencias, operación y métricas en vivo de {storeShortName}. El asistente
          lee los datos reales de la tienda; las acciones sensibles se confirman en el panel.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ConciergeChat
          scope={{ kind: "staff" }}
          pulseSnapshot={
            summary
              ? {
                  pendingCount,
                  estimatedWaitMinutes,
                  ordersCount,
                  revenueCents: summary.revenue_cents,
                  lowStockCount,
                  currency,
                  showFinancials,
                }
              : undefined
          }
        />

        <aside aria-label="Pulso operativo en vivo" className="space-y-3">
          {/* Card 1: Pulso operativo */}
          <Card spotlight={false} className="p-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                Hoy en {storeShortName}
              </p>
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  online ? "animate-pulse-soft bg-accent" : "bg-muted",
                )}
              />
            </div>

            {!online && !summary ? (
              <div className="mt-3 flex items-center gap-2 text-xs text-muted">
                <WifiOff className="size-3.5 text-accent" aria-hidden />
                <span>Pulso en pausa sin conexión.</span>
              </div>
            ) : summaryQuery.isLoading ? (
              <div className="mt-3 space-y-2.5">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {showFinancials && summary?.revenue_cents !== undefined ? (
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-muted">Ventas de hoy</span>
                    <span className="num text-sm font-semibold text-fg">
                      {formatMoney(summary.revenue_cents, currency)}
                    </span>
                  </div>
                ) : null}

                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted">Pedidos de hoy</span>
                  <span className="num text-sm font-semibold text-fg">{ordersCount}</span>
                </div>

                {isCashier ? (
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-muted">Artículos vendidos</span>
                    <span className="num text-sm font-semibold text-fg">{itemsSold}</span>
                  </div>
                ) : null}

                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted">Por aprobar</span>
                  <span
                    className={cn(
                      "num text-sm font-semibold",
                      pendingCount > 0 ? "text-accent" : "text-fg",
                    )}
                  >
                    {pendingCount}
                  </span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted">En preparación</span>
                  <span className="num text-sm font-semibold text-fg">{preparingCount}</span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted">Listos</span>
                  <span className="num text-sm font-semibold text-fg">{readyCount}</span>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted">Espera estimada</span>
                  <span className="num text-sm font-semibold text-fg">{estimatedWaitMinutes} min</span>
                </div>
              </div>
            )}

            <SafeAppLink
              to="/app/orders"
              className="mt-4 flex min-h-11 items-center justify-between rounded-md border border-line bg-surface-2 px-3 text-xs text-fg transition-colors hover:border-accent"
            >
              <span>Revisar pedidos</span>
              <ArrowUpRight className="size-3.5 text-accent" aria-hidden />
            </SafeAppLink>
          </Card>

          {/* Card 2: Existencias */}
          <Card spotlight={false} className="p-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Existencias</p>
              <Badge tone={lowStockCount + outOfStockCount > 0 ? "warning" : "success"}>
                {lowStockCount + outOfStockCount}
              </Badge>
            </div>

            {summaryQuery.isLoading ? (
              <div className="mt-3 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : (
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted">Por agotarse</span>
                  <span className={cn("num font-semibold", lowStockCount > 0 ? "text-accent" : "text-fg")}>
                    {lowStockCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Agotados</span>
                  <span className={cn("num font-semibold", outOfStockCount > 0 ? "text-accent" : "text-fg")}>
                    {outOfStockCount}
                  </span>
                </div>
              </div>
            )}

            {!isCashier ? (
              <SafeAppLink
                to="/app/inventory"
                className="mt-3 inline-flex min-h-11 items-center gap-1 text-xs text-muted transition-colors hover:text-fg"
              >
                <span>Ir a Inventario</span>
                <ArrowUpRight className="size-3.5" aria-hidden />
              </SafeAppLink>
            ) : null}
          </Card>

          {/* Card 3: Más vendidos */}
          <Card spotlight={false} className="p-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Más vendidos hoy</p>
            {summaryQuery.isLoading ? (
              <div className="mt-3 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            ) : topProducts.length === 0 ? (
              <p className="mt-3 text-xs text-muted">Aún no hay productos vendidos hoy.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {topProducts.slice(0, 4).map((item, idx) => {
                  const qty = item.qty_sold ?? item.quantity ?? 0;
                  return (
                    <li
                      key={item.product_id ?? `${item.name}-${idx}`}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="min-w-0 truncate text-fg">{item.name}</span>
                      <span className="num shrink-0 font-mono text-muted">{qty} u.</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </section>
  );
}
