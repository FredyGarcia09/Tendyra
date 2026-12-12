import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowUpRight, RotateCcw, ShoppingBag, Store } from "lucide-react";
import { cn } from "@/design/cn";
import { Button, Dialog, Drawer, toast } from "@/design/components/ui";
import {
  enterPanel,
  resetDemo,
  setRole,
  useDemoStore,
} from "@/data/store";
import { STAFF_ROLE_LABELS, type StaffRole } from "@/data/types";
import { StoreMark } from "./StoreMark";
import { onOpenBusinessSwitcher } from "./switcherBus";

const ROLES: StaffRole[] = ["propietario", "encargado", "cajero"];

export function BusinessSwitcher() {
  const state = useDemoStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [roleOverride, setRoleOverride] = useState<StaffRole | null>(null);
  const role: StaffRole = state.session?.role ?? roleOverride ?? "propietario";

  useEffect(() => onOpenBusinessSwitcher(() => setOpen(true)), []);

  const path = location.pathname;
  const currentSlug = path.startsWith("/panel/")
    ? path.split("/")[2]
    : path.startsWith("/s/")
      ? path.split("/")[2]
      : undefined;

  const pendingBySlug = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of state.orders) {
      if (order.status === "pendiente") {
        map.set(order.businessSlug, (map.get(order.businessSlug) ?? 0) + 1);
      }
    }
    return map;
  }, [state.orders]);

  const onPanel = path.startsWith("/panel/");
  const onCatalog = path.startsWith("/s/");
  const position = onCatalog
    ? "left-4 bottom-20 md:left-6 md:bottom-6"
    : "left-4 bottom-4 sm:left-6 sm:bottom-6";

  function chooseRole(nextRole: StaffRole) {
    setRoleOverride(nextRole);
    if (state.session) setRole(nextRole);
  }

  function openStore(slug: string) {
    setOpen(false);
    navigate(`/s/${slug}`);
  }

  function openPanel(slug: string) {
    enterPanel(slug, role);
    setOpen(false);
    navigate(`/panel/${slug}`);
  }

  function handleReset() {
    resetDemo();
    setConfirmReset(false);
    setOpen(false);
    toast.success("Datos iniciales restablecidos.");
  }

  return (
    <>
      {!onPanel ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label="Explorar los negocios y cambiar de rol"
          title="Cambiar de negocio o rol"
          className={cn(
            "fixed z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface/95 py-2 pr-2.5 pl-2.5 text-xs font-medium text-fg shadow-xl backdrop-blur-sm transition-colors hover:border-accent sm:pr-4",
            position,
          )}
        >
          <span className="inline-flex size-7 items-center justify-center rounded-full border border-accent-strong/60 bg-surface-2">
            <Store className="size-3.5 text-accent" aria-hidden />
          </span>
          <span className="hidden sm:inline">Negocios</span>
          {state.session ? (
            <span className="hidden font-mono text-[10px] text-muted sm:inline">
              {STAFF_ROLE_LABELS[state.session.role]}
            </span>
          ) : null}
        </button>
      ) : null}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Explorar negocios"
        side="right"
      >
        <p className="text-sm text-muted">
          Entra a cualquier tienda como cliente o abre su panel con el rol que quieras probar.
          Todo lo que cambies se conserva en este dispositivo.
        </p>

        <div className="mt-5 rounded-lg border border-line bg-surface-2 p-3">
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
            Rol para el panel
          </p>
          <div
            className="mt-2 grid grid-cols-3 gap-1"
            role="group"
            aria-label="Elegir rol para el panel"
          >
            {ROLES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => chooseRole(item)}
                aria-pressed={role === item}
                className={cn(
                  "min-h-11 rounded-md border px-2 text-xs font-medium transition-colors",
                  role === item
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-surface text-muted hover:text-fg",
                )}
              >
                {STAFF_ROLE_LABELS[item]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            El cajero consulta existencias y opera pedidos; propietario y encargado editan el
            catálogo y ven todas las métricas.
          </p>
        </div>

        <ul className="mt-5 space-y-2.5">
          {state.businesses.map((business) => {
            const pending = pendingBySlug.get(business.slug) ?? 0;
            const active = currentSlug === business.slug;
            return (
              <li
                key={business.slug}
                className={cn(
                  "rounded-lg border bg-surface p-3",
                  active ? "border-accent-strong/70" : "border-line",
                )}
              >
                <div className="flex items-start gap-3">
                  <StoreMark business={business} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-fg">{business.name}</p>
                      {active ? (
                        <span className="font-mono text-[9px] uppercase tracking-wider text-accent">
                          Aquí
                        </span>
                      ) : null}
                      {pending > 0 ? (
                        <span className="num rounded-full border border-accent-strong/60 px-1.5 py-0.5 text-[10px] text-accent">
                          {pending} por aprobar
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">{business.businessType}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openStore(business.slug)}
                    className="w-full"
                  >
                    <ShoppingBag className="size-3.5 text-accent" aria-hidden />
                    Ver tienda
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openPanel(business.slug)}
                    className="w-full"
                  >
                    Abrir panel
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-6 flex flex-col gap-2 border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => setConfirmReset(true)}
            className="justify-start text-muted hover:text-fg"
          >
            <RotateCcw className="size-4" aria-hidden />
            Restablecer datos iniciales
          </Button>
          <p className="font-mono text-[10px] leading-relaxed text-muted">
            Restablecer vuelve a los catálogos, pedidos y conversaciones iniciales.
          </p>
        </div>
      </Drawer>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="¿Restablecer los datos?"
        description="Se restaurarán los catálogos, pedidos, existencias y conversaciones iniciales. Los cambios que hiciste en este dispositivo se perderán."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={handleReset}>
              Restablecer
            </Button>
          </>
        }
      />
    </>
  );
}
