import { useMemo } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CreditCard as CardIcon,
  ChefHat,
  Layers,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  Store,
  Zap,
} from "lucide-react";
import { Badge, buttonStyles, Card } from "@/design/components/ui";
import { fadeUp, stagger } from "@/design/motion";
import { enterPanel, useDemoStore } from "@/data/store";
import { formatMoney } from "@/lib/money";
import { formatTime } from "@/lib/date";
import { getBusinessMetrics } from "@/lib/metrics";
import { estimateWait } from "@/lib/orders";
import { StoreMark } from "@/features/shared/StoreMark";
import { SignalWave } from "@/features/concierge/SignalWave";

const INDUSTRIES = [
  "Pizza",
  "Tacos",
  "Café de especialidad",
  "Boutique",
  "Panadería",
  "Abarrotes",
  "Ferretería",
  "Joyería",
  "Papelería",
  "Florería",
] as const;

const CAPABILITIES = [
  {
    tag: "01 · Caja",
    title: "Cobra sin fricción",
    description:
      "Un POS táctil con búsqueda instantánea, ticket impreso y existencias que se ajustan al cobrar.",
    icon: Zap,
  },
  {
    tag: "02 · Inventario",
    title: "Cada pieza en su lugar",
    description:
      "Categorías, precios, disponibilidad y alertas de existencias en una vista que todo el equipo entiende.",
    icon: Layers,
  },
  {
    tag: "03 · Pedidos",
    title: "Una sola cola de trabajo",
    description:
      "Catálogo, Concierge y mostrador aterrizan en el mismo panel. La sucursal aprueba con un clic.",
    icon: ReceiptText,
  },
  {
    tag: "04 · Concierge",
    title: "Atención con memoria",
    description:
      "Responde con precios reales, revisa la cocina, consulta pedidos y toma nuevas órdenes en español.",
    icon: ChefHat,
  },
] as const;

const STEPS = [
  {
    number: "01",
    title: "El cliente pide",
    description: "Desde el catálogo público o conversando con el Concierge en su tienda.",
  },
  {
    number: "02",
    title: "La sucursal recibe",
    description: "El pedido aparece como pendiente con una alerta visible en Órdenes y Resumen.",
  },
  {
    number: "03",
    title: "Se aprueba y se mueve",
    description: "Con un clic pasa a preparación, se descuenta inventario y las métricas se actualizan.",
  },
  {
    number: "04",
    title: "El cliente consulta",
    description: "El Concierge responde con el estado actualizado de la orden en la misma conversación.",
  },
] as const;

function SignalDivider() {
  return (
    <div className="signal-rule" aria-hidden>
      <span />
    </div>
  );
}

export default function LandingPage() {
  const state = useDemoStore();

  const leadBusiness = state.businesses[0];
  const leadMetrics = useMemo(
    () =>
      leadBusiness
        ? getBusinessMetrics(leadBusiness, state.products, state.orders, "hoy")
        : null,
    [leadBusiness, state.products, state.orders],
  );

  const liveOrder = useMemo(() => {
    const orders = state.orders
      .filter((order) => order.businessSlug === leadBusiness?.slug)
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return orders.find((order) => order.status === "pendiente") ?? orders[0];
  }, [state.orders, leadBusiness?.slug]);

  const totals = useMemo(() => {
    const pending = state.orders.filter((order) => order.status === "pendiente").length;
    const productCount = state.products.length;
    const rating =
      state.businesses.reduce((sum, business) => sum + business.rating, 0) /
      Math.max(1, state.businesses.length);
    return { pending, productCount, rating };
  }, [state]);

  return (
    <div className="grain min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2.5 font-display text-2xl tracking-tight"
          >
            <span className="size-2.5 rounded-full bg-accent" aria-hidden />
            <span>Tendyra</span>
          </Link>

          <nav aria-label="Principal" className="hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#negocios" className="transition-colors hover:text-fg">
              Negocios
            </a>
            <a href="#producto" className="transition-colors hover:text-fg">
              Producto
            </a>
            <a href="#concierge" className="transition-colors hover:text-fg">
              Concierge
            </a>
            <Link to="/acceso" className="transition-colors hover:text-fg">
              Acceder
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex">
              <Link to="/acceso" className={buttonStyles("ghost", "md")}>
                Explorar como equipo
              </Link>
            </span>
            <Link to="/acceso" className={buttonStyles("primary", "md")}>
              Probar el panel
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="grid-lines relative overflow-hidden border-b border-line">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-12 md:items-center md:py-24">
            <motion.div
              initial="hidden"
              animate="show"
              variants={stagger}
              className="space-y-6 md:col-span-7"
            >
              <motion.div variants={fadeUp}>
                <Badge tone="accent" className="font-mono uppercase tracking-widest">
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  POS · Inventario · Pedidos · Concierge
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

              <motion.p
                variants={fadeUp}
                className="pretty max-w-xl text-base leading-relaxed text-muted sm:text-lg"
              >
                Punto de venta, inventario y catálogo con pedidos en vivo. El Concierge atiende,
                calcula y toma órdenes con los precios reales de cada negocio. Cuatro tiendas, un
                mismo panel.
              </motion.p>

              <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/acceso" className={buttonStyles("primary", "lg")}>
                  Entrar a una tienda
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link to="/s/la-fogata" className={buttonStyles("secondary", "lg")}>
                  Ver catálogo en vivo
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
              </motion.div>

              <motion.div
                variants={fadeUp}
                className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-accent" aria-hidden />
                  Pedidos con aprobación humana
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CardIcon className="size-4 text-accent" aria-hidden />
                  Inventario que se descuenta al confirmar
                </span>
              </motion.div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
              className="md:col-span-5"
            >
              {liveOrder && leadBusiness ? (
                <div className="relative">
                  <div className="absolute -inset-3 rounded-xl border border-line/60" aria-hidden />
                  <Card className="border-line bg-surface p-0" spotlight={false}>
                    <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-accent">
                          Pedido en vivo #{liveOrder.number}
                        </p>
                        <p className="mt-0.5 text-sm font-medium text-fg">
                          {leadBusiness.name} · {liveOrder.customerName}
                        </p>
                      </div>
                      <Badge tone={liveOrder.status === "pendiente" ? "warning" : "success"}>
                        {liveOrder.status === "pendiente"
                          ? "Por aprobar"
                          : liveOrder.status === "entregada"
                            ? "Entregado"
                            : "En curso"}
                      </Badge>
                    </div>

                    <div className="space-y-3 px-5 py-4">
                      {liveOrder.items.slice(0, 4).map((item) => (
                        <div
                          key={`${liveOrder.id}-${item.productId}`}
                          className="flex items-baseline justify-between gap-3 text-sm"
                        >
                          <div className="flex min-w-0 items-baseline gap-2.5">
                            <span className="num text-xs text-muted">{item.quantity}×</span>
                            <span className="truncate text-fg">{item.name}</span>
                          </div>
                          <span className="num shrink-0 text-fg">
                            {formatMoney(item.unitPriceCents * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="ticket-edge flex items-center justify-between px-5 py-4">
                      <span className="font-mono text-xs uppercase tracking-widest text-muted">
                        Total MXN
                      </span>
                      <span className="num text-2xl font-semibold text-fg">
                        {formatMoney(liveOrder.totalCents)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-line bg-surface-2 px-5 py-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-2">
                        <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
                        {liveOrder.channel === "concierge"
                          ? "Tomado por el Concierge"
                          : liveOrder.channel === "catalogo"
                            ? "Desde el catálogo"
                            : "Desde el mostrador"}
                        {" · "}
                        {formatTime(liveOrder.createdAt)}
                      </span>
                      <span className="font-mono">
                        {leadMetrics
                          ? `${leadMetrics.wait.min}–${leadMetrics.wait.max} min`
                          : ""}
                      </span>
                    </div>
                  </Card>
                </div>
              ) : null}
            </motion.div>
          </div>
        </section>

        <SignalDivider />

        <section aria-label="Giros compatibles" className="overflow-hidden border-b border-line bg-surface py-4">
          <div className="flex w-max animate-marquee items-center gap-8 whitespace-nowrap">
            {[0, 1].map((duplicate) => (
              <div
                key={duplicate}
                aria-hidden={duplicate === 1 || undefined}
                className="flex items-center gap-8 pr-8"
              >
                {INDUSTRIES.map((sector) => (
                  <span
                    key={`${duplicate}-${sector}`}
                    className="inline-flex items-center gap-8 text-sm tracking-wide text-muted"
                  >
                    <span className="font-display text-xl italic text-fg">{sector}</span>
                    <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5 border-l border-line pl-4">
              <p className="num text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                {state.businesses.length}
              </p>
              <p className="text-xs uppercase tracking-wider text-muted">Negocios operando</p>
            </div>
            <div className="space-y-1.5 border-l border-line pl-4">
              <p className="num text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                {totals.productCount}
              </p>
              <p className="text-xs uppercase tracking-wider text-muted">Productos en catálogo</p>
            </div>
            <div className="space-y-1.5 border-l border-line pl-4">
              <p className="num text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                {totals.pending}
              </p>
              <p className="text-xs uppercase tracking-wider text-muted">Pedidos por aprobar ahora</p>
            </div>
            <div className="space-y-1.5 border-l border-line pl-4">
              <p className="num text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
                {totals.rating.toFixed(1)}
              </p>
              <p className="text-xs uppercase tracking-wider text-muted">Calificación promedio</p>
            </div>
          </div>
        </section>

        <SignalDivider />

        <section id="negocios" className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs uppercase tracking-widest text-accent">
                01 · Multi-negocio
              </p>
              <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                Una plataforma. <span className="italic text-accent">Cuatro formas</span> de vender.
              </h2>
              <p className="text-base text-muted">
                Cada negocio tiene su catálogo, su equipo y sus métricas. Entra como cliente o abre
                el panel para operar con un clic.
              </p>
            </div>
            <Link to="/acceso" className={buttonStyles("secondary", "md")}>
              Ver todos los accesos
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {state.businesses.map((business, index) => {
              const products = state.products.filter(
                (product) => product.businessSlug === business.slug,
              );
              const orders = state.orders.filter(
                (order) => order.businessSlug === business.slug,
              );
              const pending = orders.filter((order) => order.status === "pendiente").length;
              const wait = estimateWait(business, orders);
              return (
                <motion.div
                  key={business.slug}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true, amount: 0.2 }}
                  variants={fadeUp}
                  transition={{ delay: index * 0.05 }}
                >
                  <Card className="flex h-full flex-col justify-between p-6">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <StoreMark business={business} size="lg" />
                        <div className="text-right">
                          <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                            {business.businessType}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted">
                            <span className="num text-fg">{business.rating.toFixed(1)}</span>
                            <span>· {business.reviewCount} reseñas</span>
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-display text-3xl leading-tight text-fg">
                          {business.name}
                        </h3>
                        <p className="text-sm leading-relaxed text-muted">{business.tagline}</p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {business.highlights.map((highlight) => (
                          <span
                            key={highlight}
                            className="rounded border border-line bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted"
                          >
                            {highlight}
                          </span>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-3 border-y border-line py-3 text-xs">
                        <div>
                          <p className="num text-lg text-fg">{products.length}</p>
                          <p className="text-muted">productos</p>
                        </div>
                        <div>
                          <p className="num text-lg text-fg">{wait.min}–{wait.max}</p>
                          <p className="text-muted">min de espera</p>
                        </div>
                        <div>
                          <p
                            className={`num text-lg ${pending > 0 ? "text-accent" : "text-fg"}`}
                          >
                            {pending}
                          </p>
                          <p className="text-muted">por aprobar</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-2">
                      <Link
                        to={`/s/${business.slug}`}
                        className={buttonStyles("secondary", "md", "w-full")}
                      >
                        <ShoppingBag className="size-4 text-accent" aria-hidden />
                        Ver tienda
                      </Link>
                      <Link
                        to={`/panel/${business.slug}`}
                        onClick={() => enterPanel(business.slug, "propietario")}
                        className={buttonStyles("primary", "md", "w-full")}
                      >
                        Abrir panel
                        <ArrowUpRight className="size-4" aria-hidden />
                      </Link>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>

        <SignalDivider />

        <section className="mx-auto max-w-6xl space-y-10 px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">
              02 · Ciclo completo
            </p>
            <h2 className="font-display text-4xl leading-tight sm:text-5xl">
              Del antojo a la cocina, <span className="italic text-accent">sin perder señal</span>.
            </h2>
            <p className="text-base text-muted">
              Un pedido no es un formulario perdido: es una alerta, una conversación y una decisión
              humana en el panel.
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
          <div className="grid gap-10 md:grid-cols-12 md:items-start">
            <div className="space-y-5 md:col-span-5">
              <p className="font-mono text-xs uppercase tracking-widest text-accent">
                03 · Un solo lugar
              </p>
              <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                El ritmo real de <span className="italic text-accent">tu mostrador</span>.
              </h2>
              <p className="text-base leading-relaxed text-muted">
                Cada pantalla está pensada para leerse en segundos: números tabulares, estados
                claros y una alerta roja cuando algo requiere atención.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {["Caja táctil", "Existencias en vivo", "Aprobación humana", "Métricas del día"].map(
                  (item) => (
                    <Badge key={item} tone="neutral">
                      {item}
                    </Badge>
                  ),
                )}
              </div>
              <Link to="/panel/la-fogata" onClick={() => enterPanel("la-fogata", "propietario")} className={buttonStyles("secondary", "md")}>
                Ver el panel de La Fogata
                <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </div>

            <div className="md:col-span-7">
              {leadBusiness && leadMetrics ? (
                <Card className="p-5 sm:p-6" spotlight={false}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
                        Resumen operativo · Hoy
                      </p>
                      <p className="mt-1 font-display text-2xl text-fg">{leadBusiness.name}</p>
                    </div>
                    <Badge tone={leadMetrics.pendingCount > 0 ? "warning" : "success"}>
                      {leadMetrics.pendingCount > 0
                        ? `${leadMetrics.pendingCount} por aprobar`
                        : "Cola al día"}
                    </Badge>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        Ingresos
                      </p>
                      <p className="num mt-1 text-xl font-semibold text-fg sm:text-2xl">
                        {formatMoney(leadMetrics.revenueCents)}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        Pedidos
                      </p>
                      <p className="num mt-1 text-xl font-semibold text-fg sm:text-2xl">
                        {leadMetrics.orderCount}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        Ticket
                      </p>
                      <p className="num mt-1 text-xl font-semibold text-fg sm:text-2xl">
                        {formatMoney(leadMetrics.avgTicketCents)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-line pt-4">
                    <div className="flex items-end justify-between gap-2">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        Ritmo de ventas
                      </p>
                      <p className="font-mono text-[10px] text-muted">Hoy</p>
                    </div>
                    <div className="mt-3 flex h-24 items-end gap-1.5">
                      {leadMetrics.series.map((point) => {
                        const max = Math.max(
                          1,
                          ...leadMetrics.series.map((entry) => entry.revenueCents),
                        );
                        const height = Math.max(4, Math.round((point.revenueCents / max) * 100));
                        return (
                          <div
                            key={point.label}
                            className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                          >
                            <div className="flex h-16 w-full items-end">
                              <div
                                className="w-full rounded-t-sm bg-accent/80"
                                style={{ height: `${height}%` }}
                                title={`${point.label} · ${formatMoney(point.revenueCents)}`}
                              />
                            </div>
                            <span className="font-mono text-[8px] text-muted">{point.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <span className="size-2 rounded-full bg-accent" aria-hidden />
                      Cocina con {leadMetrics.wait.activeCount} pedidos activos
                    </div>
                    <span className="font-mono text-xs text-fg">
                      {leadMetrics.wait.min}–{leadMetrics.wait.max} min
                    </span>
                  </div>
                </Card>
              ) : null}
            </div>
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
                    <h3 className="mt-5 font-display text-2xl leading-tight text-fg">
                      {capability.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {capability.description}
                    </p>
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
                <p className="font-mono text-xs uppercase tracking-widest text-accent">
                  04 · Concierge
                </p>
                <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                  Atención continua con <span className="italic text-accent">señal limpia</span>.
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                  El Concierge conoce el catálogo de cada tienda, calcula con precios reales,
                  revisa la carga de cocina y registra pedidos pendientes de confirmación. Nada de
                  cifras inventadas ni acciones sin supervisión.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link to="/s/la-fogata?concierge=1" className={buttonStyles("primary", "md")}>
                    Hablar con el Concierge
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                  <Link to="/s/atelier-nube?concierge=1" className={buttonStyles("secondary", "md")}>
                    Probar en una boutique
                  </Link>
                </div>
              </div>

              <div className="md:col-span-5">
                <div className="rounded-lg border border-line bg-bg p-4">
                  <div className="flex items-center justify-between border-b border-line pb-3">
                    <div className="flex items-center gap-2">
                      <SignalWave active size="sm" />
                      <span className="font-display text-lg text-fg">Concierge</span>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-muted">
                      La Fogata
                    </span>
                  </div>
                  <div className="space-y-3 pt-3 text-sm">
                    <div className="flex justify-end">
                      <p className="max-w-[85%] rounded-lg border border-accent-strong/50 bg-surface-2 px-3 py-2 text-fg">
                        ¿Cuánto tarda una margarita a domicilio?
                      </p>
                    </div>
                    <div className="flex justify-start">
                      <p className="max-w-[90%] rounded-lg border border-line bg-surface px-3 py-2 leading-relaxed text-fg">
                        Ahora mismo estamos a 26–32 min para recoger; a domicilio suma unos 10 min.
                        Hay 2 pedidos activos en cocina. ¿Te preparo una?
                      </p>
                    </div>
                    <div className="flex justify-end">
                      <p className="max-w-[85%] rounded-lg border border-accent-strong/50 bg-surface-2 px-3 py-2 text-fg">
                        Sí, quiero 2 margaritas.
                      </p>
                    </div>
                    <div className="flex justify-start">
                      <p className="max-w-[90%] rounded-lg border border-line bg-surface px-3 py-2 leading-relaxed text-fg">
                        2 × Margarita — $438.00. ¿Lo quieres para recoger o a domicilio?
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid-lines relative overflow-hidden rounded-xl border border-line bg-surface p-8 sm:p-12">
            <div className="relative max-w-2xl space-y-4">
              <p className="font-mono text-xs uppercase tracking-widest text-accent">
                La operación empieza en un clic
              </p>
              <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                Elige un negocio. <span className="italic text-accent">Haz que pase.</span>
              </h2>
              <p className="text-base text-muted">
                Pide como cliente, aprueba como encargado y consulta como dueño. Cada negocio ya
                tiene catálogo, pedidos y equipo; entra y mira cómo se mueve todo.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link to="/acceso" className={buttonStyles("primary", "lg")}>
                  Elegir negocio y rol
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link to="/s/la-fogata" className={buttonStyles("secondary", "lg")}>
                  <Store className="size-4 text-accent" aria-hidden />
                  Entrar como cliente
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
              Punto de venta, inventario, pedidos y Concierge para negocios que no se detienen.
            </p>
            <p className="font-mono text-[10px] text-muted">Ciudad de México · Atención en español</p>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Tiendas</p>
            <div className="grid grid-cols-2 gap-1.5">
              {state.businesses.map((business) => (
                <Link
                  key={business.slug}
                  to={`/s/${business.slug}`}
                  className="text-muted transition-colors hover:text-fg"
                >
                  {business.shortName}
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Operación</p>
            <Link to="/acceso" className="block text-muted transition-colors hover:text-fg">
              Acceder al panel
            </Link>
            <Link
              to="/panel/la-fogata"
              onClick={() => enterPanel("la-fogata", "propietario")}
              className="block text-muted transition-colors hover:text-fg"
            >
              Panel de La Fogata
            </Link>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted">
              <BarChart3 className="size-3.5 text-accent" aria-hidden />
              Tus cambios se guardan en este dispositivo.
            </p>
          </div>
        </div>
        <div className="mx-auto mt-8 flex max-w-6xl flex-col gap-2 border-t border-line px-4 pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© 2026 Tendyra. Hecho para negocios que no se detienen.</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-accent" aria-hidden />
            Aprobación humana en cada pedido.
          </span>
        </div>
      </footer>
    </div>
  );
}
