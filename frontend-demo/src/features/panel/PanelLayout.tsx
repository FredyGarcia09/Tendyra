import { useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate, useParams } from "react-router";
import {
  ExternalLink,
  LayoutGrid,
  LogOut,
  Package,
  ReceiptText,
  ShoppingBag,
  Store,
} from "lucide-react";
import { cn } from "@/design/cn";
import { Button, toast } from "@/design/components/ui";
import { enterPanel, setRole, setSession, useDemoStore } from "@/data/store";
import { STAFF_ROLE_LABELS, type StaffRole } from "@/data/types";
import { NotFoundPage } from "@/app/NotFoundPage";
import { SignalWave } from "@/features/concierge/SignalWave";
import { openBusinessSwitcher } from "@/features/shared/switcherBus";

const ROLES: StaffRole[] = ["propietario", "encargado", "cajero"];

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function PanelLayout() {
  const { slug = "" } = useParams<{ slug: string }>();
  const state = useDemoStore();
  const navigate = useNavigate();
  const business = state.businesses.find((item) => item.slug === slug);
  const role =
    state.session?.businessSlug === slug ? state.session.role : "propietario";

  useEffect(() => {
    if (!business) return;
    if (!state.session || state.session.businessSlug !== slug) {
      enterPanel(slug, "propietario");
    }
  }, [business, slug, state.session]);

  if (!business) {
    return <NotFoundPage />;
  }

  const staffName = business.staff[role];
  const pendingCount = state.orders.filter(
    (order) => order.businessSlug === slug && order.status === "pendiente",
  ).length;

  const navItems = [
    { to: `/panel/${slug}`, label: "Resumen", short: "Inicio", icon: LayoutGrid, end: true, badge: 0 },
    { to: `/panel/${slug}/caja`, label: "Caja POS", short: "Caja", icon: ShoppingBag, end: false, badge: 0 },
    { to: `/panel/${slug}/inventario`, label: "Inventario", short: "Inven.", icon: Package, end: false, badge: 0 },
    { to: `/panel/${slug}/ordenes`, label: "Órdenes", short: "Órdenes", icon: ReceiptText, end: false, badge: pendingCount },
    { to: `/panel/${slug}/concierge`, label: "Concierge", short: "Señal", icon: null, end: false, badge: 0 },
  ] as const;

  function changeRole(nextRole: StaffRole) {
    setRole(nextRole);
    toast.info(`Ahora estás en el panel como ${STAFF_ROLE_LABELS[nextRole].toLowerCase()}.`);
  }

  function handleLogout() {
    setSession(null);
    navigate("/");
  }

  return (
    <div className="flex min-h-dvh bg-bg text-fg">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface md:flex">
        <div className="border-b border-line px-5 py-5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-2xl tracking-tight"
          >
            <span className="size-2 rounded-full bg-accent" aria-hidden />
            <span>Tendyra</span>
          </Link>
          <p className="mt-1 truncate text-xs text-muted">{business.name}</p>
          <button
            type="button"
            onClick={openBusinessSwitcher}
            className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-md border border-line bg-bg px-2.5 text-xs text-muted transition-colors hover:border-accent hover:text-fg"
          >
            <Store className="size-3.5 text-accent" aria-hidden />
            Cambiar negocio
          </button>
        </div>

        <nav aria-label="Navegación del panel" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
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
                      <Icon
                        className={cn("size-4", isActive ? "text-accent" : "text-muted")}
                        aria-hidden
                      />
                    ) : (
                      <SignalWave size="sm" active={false} />
                    )}
                    <span className="flex-1">{item.label}</span>
                    {item.badge && item.badge > 0 ? (
                      <span className="num inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-on-accent">
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}

          <Link
            to={`/s/${slug}`}
            className="mt-4 flex min-h-11 items-center justify-between rounded-md border border-line bg-bg px-3 text-xs text-muted transition-colors hover:border-accent hover:text-fg"
          >
            <span className="truncate">Catálogo público</span>
            <ExternalLink className="size-3.5 shrink-0 text-accent" aria-hidden />
          </Link>
        </nav>

        <div className="space-y-3 border-t border-line p-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-xs text-fg">
              {initials(staffName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{staffName}</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                {STAFF_ROLE_LABELS[role]}
              </p>
            </div>
          </div>

          <label htmlFor="panel-role" className="sr-only">
            Cambiar rol
          </label>
          <select
            id="panel-role"
            value={role}
            onChange={(event) => changeRole(event.target.value as StaffRole)}
            className="min-h-11 w-full rounded-md border border-line bg-bg px-2.5 text-xs text-fg focus:border-accent"
          >
            {ROLES.map((item) => (
              <option key={item} value={item}>
                Ver como {STAFF_ROLE_LABELS[item]}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/s/${slug}`}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-line bg-surface-2 px-2 text-xs text-fg transition-colors hover:border-accent"
            >
              <Store className="size-3.5 text-accent" aria-hidden />
              Tienda
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="w-full border border-line text-muted hover:text-fg"
            >
              <LogOut className="size-3.5" aria-hidden />
              Salir
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-bg/95 px-4 backdrop-blur-sm sm:px-6 md:hidden">
          <Link to={`/panel/${slug}`} className="flex min-w-0 items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />
            <span className="truncate font-display text-xl">{business.shortName}</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={openBusinessSwitcher}
              aria-label="Cambiar de negocio"
            >
              <Store className="size-4 text-accent" aria-hidden />
            </Button>
            <label htmlFor="mobile-role" className="sr-only">
              Cambiar rol
            </label>
            <select
              id="mobile-role"
              value={role}
              onChange={(event) => changeRole(event.target.value as StaffRole)}
              className="min-h-11 max-w-32 rounded-md border border-line bg-surface px-2 text-xs text-fg focus:border-accent"
            >
              {ROLES.map((item) => (
                <option key={item} value={item}>
                  {STAFF_ROLE_LABELS[item]}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              aria-label="Salir del panel"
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
        aria-label="Navegación móvil del panel"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors",
                  isActive ? "text-fg" : "text-muted hover:text-fg",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {Icon ? (
                    <Icon
                      className={cn("size-4", isActive ? "text-accent" : "text-muted")}
                      aria-hidden
                    />
                  ) : (
                    <SignalWave size="sm" active={false} />
                  )}
                  <span className="truncate">{item.short}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute top-1.5 right-1/2 translate-x-4 rounded-full bg-accent px-1.5 text-[9px] font-semibold text-on-accent">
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
