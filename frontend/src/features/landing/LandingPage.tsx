import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  ChefHat,
  Clock3,
  CreditCard as CardIcon,
  Layers,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Zap,
} from "lucide-react";
import { Badge, Button, buttonStyles, Card, Input, Skeleton } from "@/design/components/ui";
import { fadeUp, stagger } from "@/design/motion";
import { StoreMark } from "@/features/shared/StoreMark";
import { api, type Paged } from "@/lib/api";
import { BUSINESS_TYPE_LABELS, BUSINESS_TYPE_OPTIONS, type TenantSettings } from "@/lib/auth";

export interface PublicStoreSummary {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  currency?: string;
  is_open?: boolean;
  estimated_wait_minutes?: number | null;
  product_count?: number | null;
  products_count?: number | null;
  tagline?: string | null;
  short_name?: string | null;
  monogram?: string | null;
  highlights?: string[];
  hours?: string | null;
  settings?: TenantSettings;
}

const INDUSTRIES = [
  "Comida",
  "Café de especialidad",
  "Boutique",
  "Ropa",
  "Panadería",
  "Abarrotes",
  "Ferretería",
  "Servicios",
  "Papelería",
  "Florería",
] as const;

const CAPABILITIES = [
  {
    tag: "01 · Caja",
    title: "Cobra sin fricción",
    description:
      "Un POS táctil local-first con búsqueda instantánea, ticket impreso y existencias que se ajustan al cobrar incluso sin red.",
    icon: Zap,
  },
  {
    tag: "02 · Inventario",
    title: "Cada pieza en su lugar",
    description:
      "Categorías ordenadas, precios calculados en servidor, sincronización delta y alertas de existencias bajas en vivo.",
    icon: Layers,
  },
  {
    tag: "03 · Órdenes",
    title: "Una sola cola de trabajo",
    description:
      "Catálogo público, Concierge y mostrador aterrizan en el mismo panel. Tu equipo confirma con un clic.",
    icon: ReceiptText,
  },
  {
    tag: "04 · Concierge",
    title: "Atención con señal limpia",
    description:
      "Responde con precios y existencias reales de tu catálogo, calcula la espera actual y registra órdenes verificadas.",
    icon: ChefHat,
  },
] as const;

const STEPS = [
  {
    number: "01",
    title: "El cliente pide",
    description: "Desde tu catálogo público /s/tu-tienda o conversando con el Concierge.",
  },
  {
    number: "02",
    title: "La sucursal recibe",
    description: "El pedido aparece como pendiente con alerta en vivo en Órdenes y Resumen.",
  },
  {
    number: "03",
    title: "Se aprueba y se mueve",
    description: "Con un clic pasa a preparación, se descuenta inventario y se actualiza la espera.",
  },
  {
    number: "04",
    title: "El cliente consulta",
    description: "El cliente revisa el avance de su folio con seguridad o recibe respuesta del Concierge.",
  },
] as const;

const WAVE_BARS = [
  { delay: "0ms", height: "h-3" },
  { delay: "120ms", height: "h-6" },
  { delay: "240ms", height: "h-8" },
  { delay: "360ms", height: "h-5" },
  { delay: "480ms", height: "h-7" },
] as const;

function SignalDivider() {
  return (
    <div className="signal-rule" aria-hidden>
      <span />
    </div>
  );
}

function formatWaitLabel(minutes?: number | null): string {
  if (typeof minutes !== "number" || minutes <= 0) return "Entrega inmediata";
  return `~${minutes} min de espera`;
}

export default function LandingPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string>("");

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(searchInput.trim()), 260);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const directory = useInfiniteQuery({
    queryKey: ["public", "stores", debouncedQuery, selectedType],
    queryFn: ({ pageParam, signal }) =>
      api.get<Paged<PublicStoreSummary>>(
        "/public/stores",
        {
          q: debouncedQuery || undefined,
          business_type: selectedType || undefined,
          cursor: pageParam || undefined,
          limit: 12,
        },
        signal,
      ),
    initialPageParam: "",
    getNextPageParam: (lastPage) => (lastPage.page.has_more ? (lastPage.page.next_cursor ?? undefined) : undefined),
    retry: 1,
  });

  const stores = directory.data?.pages.flatMap((page) => page.data) ?? [];
  const featuredStore = stores[0];
  const hasActiveFilter = Boolean(debouncedQuery || selectedType);

  return (
    <div className="grain min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" viewTransition className="inline-flex min-h-11 items-center gap-2.5 font-display text-2xl tracking-tight">
            <span className="size-2.5 rounded-full bg-accent" aria-hidden />
            <span>Tendyra</span>
          </Link>

          <nav aria-label="Principal" className="hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#negocios" className="transition-colors hover:text-fg">
              Tiendas
            </a>
            <a href="#ciclo" className="transition-colors hover:text-fg">
              Cómo funciona
            </a>
            <a href="#producto" className="transition-colors hover:text-fg">
              Operación
            </a>
            <a href="#concierge" className="transition-colors hover:text-fg">
              Concierge
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/login" viewTransition className={buttonStyles("ghost", "md")}>
              Entrar
            </Link>
            <Link to="/register" viewTransition className={buttonStyles("primary", "md")}>
              <span>Abrir tienda</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="grid-lines relative overflow-hidden border-b border-line">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-12 md:items-center md:py-24">
            <motion.div initial="hidden" animate="show" variants={stagger} className="space-y-6 md:col-span-7">
              <motion.div variants={fadeUp}>
                <Badge tone="accent" className="font-mono uppercase tracking-widest">
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  POS Local-First · Catálogo · Concierge IA
                </Badge>
              </motion.div>

              <motion.h1
                variants={fadeUp}
                className="balance font-display text-5xl leading-[0.96] tracking-tight text-fg sm:text-6xl lg:text-7xl"
              >
                Toda tu operación,
                <br />
                en una <span className="italic text-accent">sola señal</span>.
              </motion.h1>

              <motion.p variants={fadeUp} className="pretty max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Punto de venta que cobra incluso sin red, inventario en vivo, escaparate público para tus clientes y un
                Concierge IA conectado a tu stock real.
              </motion.p>

              <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/register" viewTransition className={buttonStyles("primary", "lg")}>
                  <span>Abrir mi tienda</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link to="/login" viewTransition className={buttonStyles("secondary", "lg")}>
                  <span>Iniciar sesión</span>
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </motion.div>

              <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-accent" aria-hidden />
                  Precios y stock validados por servidor
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CardIcon className="size-4 text-accent" aria-hidden />
                  PWA local-first · es-MX
                </span>
              </motion.div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
              className="md:col-span-5"
            >
              {featuredStore ? (
                <div className="relative">
                  <div className="edge-soft absolute -inset-3 rounded-xl border" aria-hidden />
                  <Card className="border-line bg-surface p-0" spotlight={false}>
                    <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-accent">Tienda en vivo</p>
                        <p className="mt-0.5 text-sm font-medium text-fg">
                          {BUSINESS_TYPE_LABELS[featuredStore.business_type] ?? featuredStore.business_type}
                        </p>
                      </div>
                      <Badge tone={featuredStore.is_open === false ? "neutral" : "success"}>
                        {featuredStore.is_open === false ? "Cerrado" : "Abierto"}
                      </Badge>
                    </div>

                    <div className="space-y-4 px-5 py-5">
                      <div className="flex items-center gap-3.5">
                        <StoreMark
                          size="md"
                          businessType={featuredStore.business_type}
                          monogram={featuredStore.monogram ?? featuredStore.settings?.monogram}
                          name={featuredStore.name}
                        />
                        <div className="min-w-0">
                          <h2 className="truncate font-display text-2xl text-fg">{featuredStore.name}</h2>
                          <p className="truncate text-xs text-muted">
                            {featuredStore.tagline ?? featuredStore.settings?.tagline ?? `/s/${featuredStore.slug}`}
                          </p>
                        </div>
                      </div>

                      <div className="ticket-edge grid grid-cols-2 gap-3 pt-4 text-xs">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Espera estimada</p>
                          <p className="num mt-1 text-base font-medium text-fg">
                            {formatWaitLabel(featuredStore.estimated_wait_minutes)}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">Catálogo</p>
                          <p className="num mt-1 text-base font-medium text-fg">
                            {typeof (featuredStore.product_count ?? featuredStore.products_count) === "number"
                              ? `${featuredStore.product_count ?? featuredStore.products_count} productos`
                              : `/s/${featuredStore.slug}`}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-line bg-surface-2 px-5 py-3">
                      <span className="inline-flex items-center gap-2 text-xs text-muted">
                        <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
                        Catálogo y Concierge activos
                      </span>
                      <Link to={`/s/${featuredStore.slug}`} viewTransition className={buttonStyles("primary", "sm")}>
                        <span>Ver tienda</span>
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      </Link>
                    </div>
                  </Card>
                </div>
              ) : (
                <div className="relative">
                  <div className="edge-soft absolute -inset-3 rounded-xl border" aria-hidden />
                  <Card className="border-line bg-surface p-0" spotlight={false}>
                    <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-accent">Flujo de ticket</p>
                        <p className="mt-0.5 text-sm font-medium text-fg">Mostrador · Web · Concierge</p>
                      </div>
                      <Badge tone="neutral" className="font-mono">
                        Offline-ready
                      </Badge>
                    </div>
                    <div className="space-y-3 px-5 py-5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted">1. Cobro local en IndexedDB</span>
                        <span className="num text-xs text-fg">Idempotente</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted">2. Validación de precios y stock</span>
                        <span className="num text-xs text-fg">Servidor</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted">3. Seguimiento público y Concierge</span>
                        <span className="num text-xs text-fg">En vivo</span>
                      </div>
                    </div>
                    <div className="ticket-edge flex items-center justify-between bg-surface-2 px-5 py-3.5 text-xs text-muted">
                      <span className="inline-flex items-center gap-2">
                        <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
                        Tu tienda en minutos
                      </span>
                      <Link to="/register" viewTransition className="font-medium text-fg hover:text-accent">
                        Crear cuenta →
                      </Link>
                    </div>
                  </Card>
                </div>
              )}
            </motion.div>
          </div>
        </section>

        <SignalDivider />

        <section aria-label="Giros compatibles" className="overflow-hidden border-b border-line bg-surface py-4">
          <div className="flex w-max animate-marquee items-center gap-8 whitespace-nowrap">
            {[0, 1].map((dup) => (
              <div key={dup} aria-hidden={dup === 1 || undefined} className="flex items-center gap-8 pr-8">
                {INDUSTRIES.map((sector) => (
                  <span key={`${dup}-${sector}`} className="inline-flex items-center gap-8 text-sm tracking-wide text-muted">
                    <span className="font-display text-xl italic text-fg">{sector}</span>
                    <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section id="negocios" className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs uppercase tracking-widest text-accent">01 · Directorio en vivo</p>
              <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                Tiendas operando <span className="italic text-accent">en Tendyra</span>.
              </h2>
              <p className="text-base text-muted">
                Explora comercios públicos, revisa si están abiertos y su tiempo de espera antes de hacer tu pedido.
              </p>
            </div>
            <Link to="/register" viewTransition className={buttonStyles("secondary", "md")}>
              <Store className="size-4 text-accent" aria-hidden />
              <span>Registrar mi tienda</span>
            </Link>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar tienda por nombre..."
                aria-label="Buscar tienda"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por giro">
              <button
                type="button"
                aria-pressed={selectedType === ""}
                onClick={() => setSelectedType("")}
                className={`min-h-10 rounded-full border px-3.5 text-xs transition-colors ${
                  selectedType === ""
                    ? "border-accent bg-accent font-medium text-on-accent"
                    : "border-line bg-surface-2 text-muted hover:border-muted hover:text-fg"
                }`}
              >
                Todos
              </button>
              {BUSINESS_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selectedType === opt.value}
                  onClick={() => setSelectedType(opt.value)}
                  className={`min-h-10 rounded-full border px-3.5 text-xs transition-colors ${
                    selectedType === opt.value
                      ? "border-accent bg-accent font-medium text-on-accent"
                      : "border-line bg-surface-2 text-muted hover:border-muted hover:text-fg"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {directory.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-56" />
              <Skeleton className="h-56" />
            </div>
          ) : directory.isError ? (
            <Card spotlight={false} className="border-accent-strong/50 p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">No fue posible cargar el directorio público de tiendas.</p>
                <Button variant="secondary" size="md" onClick={() => void directory.refetch()}>
                  Reintentar
                </Button>
              </div>
            </Card>
          ) : stores.length === 0 ? (
            <Card spotlight={false} className="p-8 text-center">
              <div className="mx-auto max-w-md space-y-4">
                <span className="mx-auto inline-flex size-12 items-center justify-center rounded-lg border border-line bg-surface-2">
                  <Store className="size-5 text-accent" aria-hidden />
                </span>
                <div className="space-y-1.5">
                  <h3 className="font-display text-2xl text-fg">
                    {hasActiveFilter ? "Sin coincidencias en el directorio" : "Aún no hay tiendas públicas"}
                  </h3>
                  <p className="text-sm text-muted">
                    {hasActiveFilter
                      ? "Prueba con otro término o limpia el filtro de giro para ver todas las tiendas."
                      : "Abre la primera tienda en minutos y publica tu catálogo para recibir pedidos en línea."}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {hasActiveFilter ? (
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        setSearchInput("");
                        setDebouncedQuery("");
                        setSelectedType("");
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  ) : null}
                  <Link to="/register" viewTransition className={buttonStyles("primary", "md")}>
                    <span>Abrir mi tienda</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </div>
            </Card>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                {stores.map((store) => {
                  const isOpen = store.is_open !== false;
                  const tagline = store.tagline ?? store.settings?.tagline;
                  const monogram = store.monogram ?? store.settings?.monogram;
                  const highlights = store.highlights ?? store.settings?.highlights ?? [];
                  const hours = store.hours ?? store.settings?.hours;
                  const productCount = store.product_count ?? store.products_count;

                  return (
                    <Card key={store.id} className="flex h-full flex-col justify-between p-6">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-4">
                          <StoreMark
                            businessType={store.business_type}
                            monogram={monogram}
                            name={store.name}
                            size="lg"
                          />
                          <div className="flex flex-col items-end gap-1.5 text-right">
                            <Badge tone={isOpen ? "success" : "neutral"}>{isOpen ? "Abierto" : "Cerrado"}</Badge>
                            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                              {BUSINESS_TYPE_LABELS[store.business_type] ?? store.business_type}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <h3 className="font-display text-3xl leading-tight text-fg">{store.name}</h3>
                          {tagline ? <p className="text-sm leading-relaxed text-muted">{tagline}</p> : null}
                        </div>

                        {highlights.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {highlights.slice(0, 4).map((item) => (
                              <span
                                key={item}
                                className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-3 border-y border-line py-3 text-xs sm:grid-cols-3">
                          <div>
                            <p className="inline-flex items-center gap-1 text-muted">
                              <Clock3 className="size-3.5 text-accent" aria-hidden />
                              <span>Espera</span>
                            </p>
                            <p className="num mt-0.5 text-sm font-medium text-fg">
                              {formatWaitLabel(store.estimated_wait_minutes)}
                            </p>
                          </div>
                          {typeof productCount === "number" ? (
                            <div>
                              <p className="text-muted">Productos</p>
                              <p className="num mt-0.5 text-sm font-medium text-fg">{productCount}</p>
                            </div>
                          ) : null}
                          {hours ? (
                            <div className="col-span-2 sm:col-span-1">
                              <p className="text-muted">Horario</p>
                              <p className="mt-0.5 truncate text-sm text-fg">{hours}</p>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-3">
                        <span className="truncate font-mono text-xs text-muted">/s/{store.slug}</span>
                        <Link to={`/s/${store.slug}`} viewTransition className={buttonStyles("primary", "md")}>
                          <ShoppingBag className="size-4" aria-hidden />
                          <span>Ver tienda</span>
                          <ArrowUpRight className="size-4" aria-hidden />
                        </Link>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {directory.hasNextPage ? (
                <div className="flex justify-center">
                  <Button
                    variant="secondary"
                    size="md"
                    loading={directory.isFetchingNextPage}
                    onClick={() => void directory.fetchNextPage()}
                  >
                    Cargar más tiendas
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <SignalDivider />

        <section id="ciclo" className="mx-auto max-w-6xl space-y-10 px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">02 · Ciclo completo</p>
            <h2 className="font-display text-4xl leading-tight sm:text-5xl">
              Del antojo a la entrega, <span className="italic text-accent">sin perder señal</span>.
            </h2>
            <p className="text-base text-muted">
              Cada pedido conecta tu escaparate público, tu caja POS y tu inventario en una misma línea operativa.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <motion.div
                key={step.number}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true, amount: 0.3 }}
                variants={fadeUp}
                transition={{ delay: index * 0.05 }}
              >
                <Card className="h-full p-5">
                  <p className="font-mono text-3xl text-accent">{step.number}</p>
                  <h3 className="mt-4 font-display text-2xl leading-tight text-fg">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{step.description}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        <SignalDivider />

        <section id="producto" className="mx-auto max-w-6xl space-y-10 px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">03 · Un solo lugar</p>
            <h2 className="font-display text-4xl leading-tight sm:text-5xl">
              El ritmo real de <span className="italic text-accent">tu mostrador</span>.
            </h2>
            <p className="text-base text-muted">
              Diseñado para leerse en segundos: números tabulares, estados claros y alerta roja cuando algo requiere
              atención.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((capability, index) => {
              const Icon = capability.icon;
              return (
                <motion.div
                  key={capability.tag}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true, amount: 0.2 }}
                  variants={fadeUp}
                  transition={{ delay: index * 0.04 }}
                >
                  <Card className="h-full p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-accent">
                        {capability.tag}
                      </span>
                      <span className="inline-flex size-9 items-center justify-center rounded-md border border-line bg-surface-2">
                        <Icon className="size-4 text-accent" aria-hidden />
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-2xl leading-tight text-fg">{capability.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{capability.description}</p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>

        <SignalDivider />

        <section id="concierge" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <Card className="p-6 sm:p-10" spotlight={false}>
            <div className="grid gap-10 md:grid-cols-12 md:items-center">
              <div className="space-y-5 md:col-span-7">
                <p className="font-mono text-xs uppercase tracking-widest text-accent">04 · Concierge IA</p>
                <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                  Atención continua con <span className="italic text-accent">señal limpia</span>.
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                  El Concierge consulta el catálogo real de tu tienda, calcula tiempos con la carga actual de pedidos y
                  atiende en web y WhatsApp sin inventar precios ni existencias.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link to="/register" viewTransition className={buttonStyles("primary", "md")}>
                    <span>Activar en mi tienda</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                  <Link to="/login" viewTransition className={buttonStyles("secondary", "md")}>
                    <span>Ir al panel</span>
                  </Link>
                </div>
              </div>

              <div className="md:col-span-5">
                <div className="rounded-lg border border-line bg-bg p-4">
                  <div className="flex items-center justify-between border-b border-line pb-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-flex size-8 items-center justify-center gap-0.5 rounded-full border border-accent-strong/60 bg-surface-2 px-1.5"
                        aria-hidden
                      >
                        {WAVE_BARS.map((bar, idx) => (
                          <span
                            key={idx}
                            style={{ animationDelay: bar.delay }}
                            className={`animate-wave w-0.5 origin-center rounded-full bg-accent ${bar.height}`}
                          />
                        ))}
                      </span>
                      <span className="font-display text-lg text-fg">Concierge</span>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-muted">Web · WhatsApp</span>
                  </div>
                  <div className="space-y-3 pt-3 text-sm">
                    <div className="flex justify-end">
                      <p className="max-w-[85%] rounded-lg border border-accent-strong/50 bg-surface-2 px-3 py-2 text-fg">
                        ¿Tienen disponibilidad y cuánto tarda a domicilio?
                      </p>
                    </div>
                    <div className="flex justify-start">
                      <p className="max-w-[90%] rounded-lg border border-line bg-surface px-3 py-2 leading-relaxed text-fg">
                        Consulto el stock en vivo, te confirmo el total exacto calculado por el servidor y registro tu
                        pedido con folio de seguimiento.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid-lines-fade relative overflow-hidden rounded-xl border border-line bg-surface p-8 sm:p-12">
            <div className="relative max-w-2xl space-y-4">
              <p className="font-mono text-xs uppercase tracking-widest text-accent">Listo para operar</p>
              <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                Abre tu tienda. <span className="italic text-accent">Empieza hoy.</span>
              </h2>
              <p className="text-base text-muted">
                Da de alta tu comercio en segundos, configura tu equipo por roles y comparte tu catálogo público desde
                el primer día.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link to="/register" viewTransition className={buttonStyles("primary", "lg")}>
                  <span>Crear mi tienda</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link to="/login" viewTransition className={buttonStyles("secondary", "lg")}>
                  <span>Ya tengo cuenta</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-10">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 md:grid-cols-3">
          <div className="space-y-2">
            <p className="font-display text-2xl text-fg">Tendyra</p>
            <p className="max-w-xs text-xs leading-relaxed text-muted">
              POS local-first, inventario, pedidos y Concierge IA para comercios que no se detienen.
            </p>
            <p className="font-mono text-[10px] text-muted">es-MX · Noir Signal</p>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Directorio</p>
            {stores.length > 0 ? (
              <div className="grid grid-cols-2 gap-1.5">
                {stores.slice(0, 6).map((store) => (
                  <Link
                    key={store.id}
                    to={`/s/${store.slug}`}
                    viewTransition
                    className="truncate text-muted transition-colors hover:text-fg"
                  >
                    {store.short_name ?? store.settings?.short_name ?? store.name}
                  </Link>
                ))}
              </div>
            ) : (
              <a href="#negocios" className="block text-muted transition-colors hover:text-fg">
                Explorar tiendas públicas
              </a>
            )}
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Plataforma</p>
            <Link to="/register" viewTransition className="block text-muted transition-colors hover:text-fg">
              Abrir una tienda
            </Link>
            <Link to="/login" viewTransition className="block text-muted transition-colors hover:text-fg">
              Iniciar sesión
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
