import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight, ArrowUpRight, Layers, ReceiptText, ShieldCheck, Store, Zap } from "lucide-react";
import { Badge, Button, Card } from "@/design/components/ui";
import { fadeUp, stagger } from "@/design/motion";

const INDUSTRIES = [
  "Ropa",
  "Comida",
  "Ferretería",
  "Café",
  "Panadería",
  "Boutique",
  "Abarrotes",
  "Farmacia",
  "Papelería",
  "Librería",
] as const;

const CAPABILITIES = [
  {
    tag: "01 · Local-first",
    title: "Caja POS sin interrupciones",
    description:
      "Cobra en menos de un suspiro desde el navegador o PWA instalada. Si cae el internet, cada venta se guarda en IndexedDB con idempotencia garantizada.",
    icon: Zap,
  },
  {
    tag: "02 · Inventario",
    title: "Existencias y alertas en vivo",
    description:
      "Sincronización delta por cursor, categorías ordenadas, precios calculados siempre por el servidor y ajustes auditables.",
    icon: Layers,
  },
  {
    tag: "03 · Multicanal",
    title: "Mostrador, Web y WhatsApp",
    description:
      "Todas las órdenes aterrizan en una sola cola operativa con numeración continua, estado claro y cero duplicados.",
    icon: ReceiptText,
  },
  {
    tag: "04 · Escaparate",
    title: "Catálogo público inmediato",
    description:
      "Comparte /s/tu-tienda desde el primer minuto. Tus clientes consultan stock real y levantan pedidos sin instalar nada.",
    icon: Store,
  },
] as const;

const TICKET_LINES = [
  { qty: "2×", name: "Espresso Doble", price: "$130.00" },
  { qty: "1×", name: "Croissant de Almendra", price: "$75.00" },
  { qty: "1×", name: "Bolsa Grano Chiapas 250g", price: "$215.00" },
] as const;

const WAVE_BARS = [
  { delay: "0ms", height: "h-4" },
  { delay: "120ms", height: "h-8" },
  { delay: "240ms", height: "h-12" },
  { delay: "360ms", height: "h-7" },
  { delay: "480ms", height: "h-10" },
  { delay: "600ms", height: "h-5" },
  { delay: "720ms", height: "h-9" },
] as const;

function SignalDivider() {
  return (
    <div className="relative h-px w-full overflow-hidden bg-line" aria-hidden>
      <span className="animate-signal block h-full w-1/3 bg-accent" />
    </div>
  );
}

interface RollingCounterProps {
  target: number;
  suffix?: string;
  prefix?: string;
  label: string;
}

function RollingCounter({ target, suffix = "", prefix = "", label }: RollingCounterProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView || reduce) return;
    let raf = 0;
    const duration = 750;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduce, target]);

  const displayValue = reduce ? target : value;

  return (
    <div ref={ref} className="space-y-1.5 border-l border-line pl-4">
      <p className="num text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        {prefix}
        {displayValue.toLocaleString("es-MX")}
        {suffix}
      </p>
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="grain min-h-dvh bg-bg text-fg">
      <header className="sticky top-0 z-40 border-b border-line bg-bg">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" viewTransition className="inline-flex min-h-11 items-center gap-2.5 font-display text-2xl tracking-tight">
            <span className="size-2.5 rounded-full bg-accent" aria-hidden />
            <span>Tendyra</span>
          </Link>

          <nav aria-label="Principal" className="hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#capacidades" className="transition-colors hover:text-fg">
              Capacidades
            </a>
            <a href="#concierge" className="transition-colors hover:text-fg">
              Concierge
            </a>
            <Link to="/s/demo" viewTransition className="transition-colors hover:text-fg">
              Tienda demo
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/login" viewTransition>
              <Button variant="ghost" size="md">
                Entrar
              </Button>
            </Link>
            <Link to="/register" viewTransition>
              <Button variant="primary" size="md">
                Abrir tienda
              </Button>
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
                  POS Local-First · Catálogo · Concierge IA
                </Badge>
              </motion.div>

              <motion.h1
                variants={fadeUp}
                className="font-display text-5xl leading-[0.98] tracking-tight text-fg sm:text-6xl lg:text-7xl"
              >
                Tu tienda opera <span className="italic text-accent">sin pausa</span>, incluso sin red.
              </motion.h1>

              <motion.p variants={fadeUp} className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">
                Punto de venta de respuesta inmediata, inventario multicanal, escaparate público y un Concierge que
                atiende pedidos por web y WhatsApp con precisión de ticket de cocina.
              </motion.p>

              <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-3 pt-2">
                <Link to="/register" viewTransition>
                  <Button variant="primary" size="lg">
                    <span>Abrir mi tienda</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </Button>
                </Link>
                <Link to="/s/demo" viewTransition>
                  <Button variant="secondary" size="lg">
                    <span>Explorar tienda demo</span>
                    <ArrowUpRight className="size-4" aria-hidden />
                  </Button>
                </Link>
              </motion.div>

              <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-accent" aria-hidden />
                  Precios validados en servidor
                </span>
                <span className="font-mono">PWA instalable · es-MX</span>
              </motion.div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.12 }}
              className="md:col-span-5"
            >
              <Card className="border-line bg-surface p-0">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-widest text-accent">Ticket #0418</p>
                    <p className="text-sm font-medium text-fg">Café Signal · Mostrador</p>
                  </div>
                  <Badge tone="neutral" className="font-mono">
                    Sync OK
                  </Badge>
                </div>

                <div className="space-y-3 px-5 py-4">
                  {TICKET_LINES.map((line) => (
                    <div key={line.name} className="flex items-baseline justify-between gap-3 text-sm">
                      <div className="flex items-baseline gap-2.5">
                        <span className="num text-xs text-muted">{line.qty}</span>
                        <span className="text-fg">{line.name}</span>
                      </div>
                      <span className="num text-fg">{line.price}</span>
                    </div>
                  ))}
                </div>

                <div className="ticket-edge flex items-center justify-between px-5 py-4">
                  <span className="font-mono text-xs uppercase tracking-widest text-muted">Total MXN</span>
                  <span className="num text-2xl font-semibold text-fg">$420.00</span>
                </div>

                <div className="flex items-center justify-between border-t border-line bg-surface-2 px-5 py-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-2">
                    <span className="size-2 rounded-full bg-accent" aria-hidden />
                    Concierge activo en /s/demo
                  </span>
                  <span className="num">38 ms</span>
                </div>
              </Card>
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

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <RollingCounter target={50} prefix="< " suffix=" ms" label="Respuesta en caja local" />
            <RollingCounter target={100} suffix="%" label="Cobro operativo sin red" />
            <RollingCounter target={3} label="Canales en una misma cola" />
            <RollingCounter target={24} suffix="/7" label="Catálogo y Concierge activos" />
          </div>
        </section>

        <SignalDivider />

        <section id="capacidades" className="mx-auto max-w-6xl space-y-10 px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Arquitectura operativa</p>
            <h2 className="font-display text-4xl leading-tight sm:text-5xl">
              Diseñado para el ritmo real de <span className="italic text-accent">tu mostrador</span>.
            </h2>
            <p className="text-base text-muted">
              Cada pantalla prioriza velocidad táctil, lectura numérica tabular y resiliencia ante cortes de señal.
            </p>
          </div>

          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.15 }}
            variants={stagger}
            className="grid gap-4 md:grid-cols-2"
          >
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <motion.div key={cap.tag} variants={fadeUp}>
                  <Card className="h-full p-6">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs uppercase tracking-widest text-accent">{cap.tag}</span>
                      <span className="inline-flex size-10 items-center justify-center rounded-md border border-line bg-surface-2 text-fg">
                        <Icon className="size-4 text-accent" aria-hidden />
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-2xl text-fg">{cap.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">{cap.description}</p>
                  </Card>
                </motion.div>
              );
            })}
          </motion.div>
        </section>

        <SignalDivider />

        <section id="concierge" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <Card className="p-6 sm:p-10">
            <div className="grid gap-8 md:grid-cols-12 md:items-center">
              <div className="space-y-4 md:col-span-8">
                <p className="font-mono text-xs uppercase tracking-widest text-accent">Concierge IA</p>
                <h2 className="font-display text-3xl leading-tight sm:text-5xl">
                  Atención continua con <span className="italic text-accent">señal limpia</span>.
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
                  El Concierge consulta existencias reales en tu catálogo, responde dudas de clientes en web y WhatsApp, y
                  prepara pedidos verificados por el servidor sin inventar precios ni stock.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link to="/register" viewTransition>
                    <Button variant="primary" size="md">
                      Activar en mi tienda
                    </Button>
                  </Link>
                  <Link to="/login" viewTransition>
                    <Button variant="secondary" size="md">
                      Ir al panel
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-4 border-t border-line pt-6 md:col-span-4 md:border-l md:border-t-0 md:pl-8 md:pt-0">
                <div
                  className="flex h-20 items-center gap-2 rounded-lg border border-line bg-surface-2 px-6"
                  aria-label="Forma de onda del Concierge"
                  role="img"
                >
                  {WAVE_BARS.map((bar, idx) => (
                    <span
                      key={idx}
                      style={{ animationDelay: bar.delay }}
                      className={`animate-wave w-1.5 origin-center rounded-full bg-accent ${bar.height}`}
                    />
                  ))}
                </div>
                <p className="font-mono text-xs uppercase tracking-widest text-muted">Canal Web · WhatsApp</p>
              </div>
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-display text-xl text-fg">Tendyra</p>
            <p className="text-xs text-muted">POS local-first, catálogo y Concierge IA para comercios.</p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-sm text-muted">
            <Link to="/s/demo" viewTransition className="hover:text-fg">
              Tienda demo
            </Link>
            <Link to="/login" viewTransition className="hover:text-fg">
              Iniciar sesión
            </Link>
            <Link to="/register" viewTransition className="hover:text-fg">
              Crear tienda
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
