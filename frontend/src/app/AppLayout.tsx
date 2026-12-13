import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  LayoutGrid,
  LogOut,
  Package,
  ReceiptText,
  Settings,
  ShoppingBag,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/design/cn";
import { Button, buttonStyles, toast } from "@/design/components/ui";
import { StoreMark } from "@/features/shared/StoreMark";
import { api } from "@/lib/api";
import { authKeys, logoutRequest, useMe, type UserRole } from "@/lib/auth";
import { startSync } from "@/lib/sync";
import { InstallPrompt } from "@/pwa/InstallPrompt";
import { OfflineBadge } from "@/pwa/OfflineBadge";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Propietario",
  admin: "Administrador",
  manager: "Gerente",
  cashier: "Cajero",
};

interface LiveSummaryResponse {
  counts?: {
    pending?: number;
  };
}

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  end: boolean;
  icon: LucideIcon | null;
  badge?: number;
}

function initials(name?: string): string {
  if (!name) return "EQ";
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "EQ"
  );
}

function ConciergeSignalIcon({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex size-4 items-center justify-center gap-0.5", className)} aria-hidden>
      <span className="h-2 w-0.5 rounded-full bg-current" />
      <span className="h-3.5 w-0.5 rounded-full bg-current" />
      <span className="h-2.5 w-0.5 rounded-full bg-current" />
      <span className="h-3 w-0.5 rounded-full bg-current" />
    </span>
  );
}

export function AppLayout() {
  const { data: user } = useMe();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    return startSync();
  }, []);

  const { data: liveSummary } = useQuery({
    queryKey: ["reports", "summary", "live-badge"],
    queryFn: ({ signal }) => api.get<LiveSummaryResponse>("/reports/summary", undefined, signal),
    enabled: online && Boolean(user),
    refetchInterval: 30_000,
    staleTime: 20_000,
    retry: false,
  });

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutRequest();
    } catch {
      /* si falla red, igual limpiamos sesión local */
    } finally {
      queryClient.setQueryData(authKeys.me, null);
      queryClient.clear();
      setLoggingOut(false);
      toast.info("Sesión cerrada.");
      navigate("/login", { replace: true, viewTransition: true });
    }
  };

  const slug = user?.tenant?.slug;
  const isCashier = user?.role === "cashier";
  const pendingCount = liveSummary?.counts?.pending ?? 0;

  const navItems: NavItem[] = [
    { to: "/app", label: "Resumen", shortLabel: "Inicio", end: true, icon: LayoutGrid },
    { to: "/app/pos", label: "Caja POS", shortLabel: "POS", end: false, icon: ShoppingBag },
    ...(isCashier
      ? []
      : [{ to: "/app/inventory", label: "Inventario", shortLabel: "Stock", end: false, icon: Package }]),
    {
      to: "/app/orders",
      label: "Órdenes",
      shortLabel: "Órdenes",
      end: false,
      icon: ReceiptText,
      badge: pendingCount,
    },
    { to: "/app/concierge", label: "Concierge", shortLabel: "Señal", end: false, icon: null },
    ...(isCashier
      ? []
      : [
          { to: "/app/team", label: "Equipo", shortLabel: "Equipo", end: false, icon: Users },
          { to: "/app/settings", label: "Configuración", shortLabel: "Ajustes", end: false, icon: Settings },
        ]),
  ];

  const storeTitle = user?.tenant?.settings?.short_name || user?.tenant?.name || "Mi comercio";

  return (
    <div className="flex min-h-dvh bg-bg text-fg">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <div className="border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <StoreMark
              size="sm"
              businessType={user?.tenant?.business_type}
              monogram={user?.tenant?.settings?.monogram}
              name={user?.tenant?.name}
            />
            <div className="min-w-0 flex-1">
              <Link to="/app" viewTransition className="inline-flex items-center gap-1.5 font-display text-2xl leading-none tracking-tight">
                <span>Tendyra</span>
              </Link>
              <p className="mt-1 truncate text-xs text-muted">{storeTitle}</p>
            </div>
          </div>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                viewTransition
                className={({ isActive }) =>
                  cn(
                    "flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm font-medium transition-colors",
                    isActive
                      ? "border-line bg-surface-2 text-fg"
                      : "border-transparent text-muted hover:bg-surface-2/60 hover:text-fg",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {Icon ? (
                      <Icon className={cn("size-4 shrink-0", isActive ? "text-accent" : "text-muted")} aria-hidden />
                    ) : (
                      <ConciergeSignalIcon className={cn("shrink-0", isActive ? "text-accent" : "text-muted")} />
                    )}
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span
                        aria-label={`${item.badge} órdenes pendientes`}
                        className="num inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-on-accent"
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}

          {slug ? (
            <Link
              to={`/s/${slug}`}
              viewTransition
              className="mt-4 flex min-h-11 items-center justify-between rounded-md border border-line bg-bg px-3 text-xs text-muted transition-colors hover:border-accent hover:text-fg"
            >
              <span className="truncate">Catálogo /s/{slug}</span>
              <ExternalLink className="size-3.5 shrink-0 text-accent" aria-hidden />
            </Link>
          ) : null}
        </nav>

        <div className="space-y-3 border-t border-line p-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-xs text-fg">
              {initials(user?.full_name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{user?.full_name}</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                {user ? ROLE_LABELS[user.role] : ""}
              </p>
            </div>
          </div>

          <div className={cn("grid gap-2", slug ? "grid-cols-2" : "grid-cols-1")}>
            {slug ? (
              <Link to={`/s/${slug}`} viewTransition className={buttonStyles("secondary", "sm", "w-full px-2")}>
                <Store className="size-3.5 text-accent" aria-hidden />
                <span>Ver tienda</span>
              </Link>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              loading={loggingOut}
              onClick={handleLogout}
              className="w-full border border-line text-muted hover:text-fg"
            >
              <LogOut className="size-3.5" aria-hidden />
              <span>Salir</span>
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-bg/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 md:hidden">
            <StoreMark
              size="sm"
              businessType={user?.tenant?.business_type}
              monogram={user?.tenant?.settings?.monogram}
              name={user?.tenant?.name}
            />
            <span className="truncate font-display text-xl">{storeTitle}</span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {slug ? (
              <Link
                to={`/s/${slug}`}
                viewTransition
                className={buttonStyles("ghost", "sm", "border border-line md:hidden")}
              >
                <Store className="size-3.5 text-accent" aria-hidden />
                <span>Ver tienda</span>
              </Link>
            ) : null}
            <InstallPrompt />
            <OfflineBadge />
            <Button
              variant="ghost"
              size="icon"
              loading={loggingOut}
              onClick={handleLogout}
              aria-label="Cerrar sesión"
              className="md:hidden"
            >
              <LogOut className="size-4" aria-hidden />
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-10">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Navegación móvil"
        className="scrollbar-none fixed inset-x-0 bottom-0 z-40 flex items-stretch overflow-x-auto border-t border-line bg-surface md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              viewTransition
              className={({ isActive }) =>
                cn(
                  "relative flex min-h-14 min-w-[4.25rem] flex-1 flex-col items-center justify-center gap-1 px-1.5 text-[10px] font-medium transition-colors",
                  isActive ? "text-fg" : "text-muted hover:text-fg",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {Icon ? (
                    <Icon className={cn("size-4", isActive ? "text-accent" : "text-muted")} aria-hidden />
                  ) : (
                    <ConciergeSignalIcon className={isActive ? "text-accent" : "text-muted"} />
                  )}
                  <span className="truncate">{item.shortLabel}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="num absolute top-1.5 right-1/2 translate-x-4 rounded-full bg-accent px-1.5 text-[9px] font-semibold text-on-accent">
                      {item.badge}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
