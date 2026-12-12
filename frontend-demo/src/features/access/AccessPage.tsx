import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, ArrowUpRight, ShoppingBag, Store } from "lucide-react";
import { Badge, buttonStyles, Button, Card } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { enterPanel, useDemoStore } from "@/data/store";
import { STAFF_ROLE_LABELS, type StaffRole } from "@/data/types";
import { estimateWait } from "@/lib/orders";
import { StoreMark } from "@/features/shared/StoreMark";
import { SignalWave } from "@/features/concierge/SignalWave";

const ROLES: Array<{ value: StaffRole; description: string }> = [
  { value: "propietario", description: "Todas las métricas, catálogo y equipo." },
  { value: "encargado", description: "Pedidos, cocina, inventario y ventas." },
  { value: "cajero", description: "Caja, pedidos y consulta de existencias." },
];

export default function AccessPage() {
  const state = useDemoStore();
  const navigate = useNavigate();
  const [role, setRole] = useState<StaffRole>(
    state.session?.role ?? "propietario",
  );

  function openPanel(slug: string) {
    enterPanel(slug, role);
    navigate(`/panel/${slug}`);
  }

  return (
    <main className="grain grid-lines min-h-dvh bg-bg px-4 py-6 text-fg sm:px-6 sm:py-8">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 font-display text-2xl tracking-tight"
        >
          <span className="size-2 rounded-full bg-accent" aria-hidden />
          <span>Tendyra</span>
        </Link>
        <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden />
          Volver al inicio
        </Link>
      </header>

      <div className="mx-auto mt-10 grid w-full max-w-6xl gap-10 md:mt-16 md:grid-cols-12 md:items-start">
        <section className="space-y-6 md:col-span-5 md:sticky md:top-10">
          <Badge tone="accent" className="font-mono uppercase tracking-widest">
            Acceso de equipo
          </Badge>
          <h1 className="balance font-display text-5xl leading-[0.96] sm:text-6xl">
            Elige una tienda.
            <br />
            <span className="italic text-accent">Entra a operar.</span>
          </h1>
          <p className="pretty max-w-md text-base leading-relaxed text-muted">
            No hay formularios vacíos ni configuración previa. Cada negocio ya tiene catálogo,
            pedidos, equipo y métricas. Elige el rol que quieras probar y abre su panel.
          </p>

          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="flex items-center gap-3">
              <SignalWave active size="sm" />
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
                  Operación lista
                </p>
                <p className="text-sm text-fg">Todo se guarda en este dispositivo.</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Puedes pedir como cliente, aprobar como encargado y volver a preguntar al Concierge.
              El ciclo completo queda registrado para que lo revises.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Store className="size-3.5 text-accent" aria-hidden />
              {state.businesses.length} negocios
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShoppingBag className="size-3.5 text-accent" aria-hidden />
              {state.products.length} productos cargados
            </span>
          </div>
        </section>

        <section className="md:col-span-7">
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                Entrar como
              </p>
              <p className="text-[11px] text-muted">Puedes cambiarlo dentro del panel.</p>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {ROLES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setRole(item.value)}
                  aria-pressed={role === item.value}
                  className={cn(
                    "min-h-14 rounded-md border px-3 py-2 text-left transition-colors",
                    role === item.value
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface-2 text-fg hover:border-graphite-400",
                  )}
                >
                  <span className="block text-sm font-medium">{STAFF_ROLE_LABELS[item.value]}</span>
                  <span
                    className={cn(
                      "mt-0.5 block text-[11px] leading-snug",
                      role === item.value ? "text-on-accent/80" : "text-muted",
                    )}
                  >
                    {item.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {state.businesses.map((business) => {
              const products = state.products.filter(
                (product) => product.businessSlug === business.slug,
              );
              const orders = state.orders.filter(
                (order) => order.businessSlug === business.slug,
              );
              const pending = orders.filter((order) => order.status === "pendiente").length;
              const active = state.session?.businessSlug === business.slug;
              const wait = estimateWait(business, orders);
              return (
                <Card key={business.slug} className="flex h-full flex-col justify-between p-5">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <StoreMark business={business} />
                      {pending > 0 ? (
                        <Badge tone="warning">
                          {pending} por aprobar
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Cola al día</Badge>
                      )}
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                        {business.businessType}
                      </p>
                      <h2 className="mt-1 font-display text-2xl leading-tight text-fg">
                        {business.name}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {business.tagline}
                      </p>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 border-y border-line py-2.5 text-xs">
                      <div>
                        <dt className="text-muted">Productos</dt>
                        <dd className="num mt-0.5 text-fg">{products.length}</dd>
                      </div>
                      <div>
                        <dt className="text-muted">Espera</dt>
                        <dd className="num mt-0.5 text-fg">
                          {wait.min}–{wait.max} min
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">Equipo</dt>
                        <dd className="mt-0.5 truncate text-fg">
                          {business.staff[role]}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-4 space-y-2">
                    <Button
                      type="button"
                      size="md"
                      onClick={() => openPanel(business.slug)}
                      className="w-full"
                    >
                      {active ? "Continuar en el panel" : "Abrir panel"}
                      <ArrowUpRight className="size-4" aria-hidden />
                    </Button>
                    <Link
                      to={`/s/${business.slug}`}
                      className={buttonStyles("secondary", "md", "w-full")}
                    >
                      <ShoppingBag className="size-4 text-accent" aria-hidden />
                      Entrar como cliente
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col gap-3 rounded-lg border border-line bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-fg">¿Solo quieres ver el catálogo?</p>
              <p className="mt-0.5 text-xs text-muted">
                Entra directo a la tienda de La Fogata y arma un pedido como cliente.
              </p>
            </div>
            <Link to="/s/la-fogata" className={buttonStyles("primary", "md", "shrink-0")}>
              Ir a la tienda
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </div>

      <footer className="mx-auto mt-16 flex w-full max-w-6xl flex-col gap-2 border-t border-line pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <span>Tendyra · Operación comercial.</span>
        <span className="font-mono">Atención en español</span>
      </footer>
    </main>
  );
}
