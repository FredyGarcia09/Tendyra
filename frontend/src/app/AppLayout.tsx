import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ExternalLink,
  LayoutGrid,
  LogOut,
  Package,
  ReceiptText,
  ShoppingBag,
} from "lucide-react";
import { cn } from "@/design/cn";
import { Button, toast } from "@/design/components/ui";
import { authKeys, logoutRequest, useMe, type UserRole } from "@/lib/auth";
import { startSync } from "@/lib/sync";
import { InstallPrompt } from "@/pwa/InstallPrompt";
import { OfflineBadge } from "@/pwa/OfflineBadge";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Propietario",
  admin: "Administrador",
  manager: "Gerente",
  cashier: "Cajero",
};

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

const NAV_ITEMS = [
  { to: "/app", label: "Resumen", shortLabel: "Inicio", end: true, icon: LayoutGrid },
  { to: "/app/pos", label: "Caja POS", shortLabel: "POS", end: false, icon: ShoppingBag },
  { to: "/app/inventory", label: "Inventario", shortLabel: "Stock", end: false, icon: Package },
  { to: "/app/orders", label: "Órdenes", shortLabel: "Órdenes", end: false, icon: ReceiptText },
  { to: "/app/concierge", label: "Concierge", shortLabel: "Señal", end: false, icon: null },
] as const;

export function AppLayout() {
  const { data: user } = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    return startSync();
  }, []);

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

  return (
    <div className="flex min-h-dvh bg-bg text-fg">
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-line md:bg-surface">
        <div className="border-b border-line px-5 py-5">
          <Link to="/app" viewTransition className="inline-flex items-center gap-2 font-display text-2xl tracking-tight">
            <span className="size-2 rounded-full bg-accent" aria-hidden />
            <span>Tendyra</span>
          </Link>
          <p className="mt-1 truncate text-xs text-muted">{user?.tenant?.name ?? "Mi comercio"}</p>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                viewTransition
                className={({ isActive }) =>
                  cn(
                    "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-surface-2 text-fg border border-line"
                      : "text-muted hover:bg-surface-2/60 hover:text-fg border border-transparent",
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
                    <span>{item.label}</span>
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
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-fg">{user?.full_name}</p>
            <p className="font-mono text-xs text-muted">{user ? ROLE_LABELS[user.role] : ""}</p>
          </div>
          <Button
            variant="ghost"
            size="md"
            loading={loggingOut}
            onClick={handleLogout}
            className="w-full justify-start border border-line text-muted hover:text-fg"
          >
            <LogOut className="size-4" aria-hidden />
            <span>Cerrar sesión</span>
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-bg px-4 sm:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <span className="size-2 rounded-full bg-accent" aria-hidden />
            <span className="font-display text-xl">Tendyra</span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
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

        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-10">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              viewTransition
              className={({ isActive }) =>
                cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors",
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
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
