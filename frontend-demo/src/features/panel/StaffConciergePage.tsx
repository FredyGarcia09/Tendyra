import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { ArrowUpRight, RotateCcw, SendHorizontal, ShieldCheck } from "lucide-react";
import { Badge, Button, Card } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { getDemoState, useDemoStore } from "@/data/store";
import type { Order } from "@/data/types";
import { formatTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { getBusinessMetrics } from "@/lib/metrics";
import { estimateWait } from "@/lib/orders";
import { respondToStaff } from "@/features/concierge/engine";
import { SignalWave } from "@/features/concierge/SignalWave";

interface StaffMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
}

const STAFF_SUGGESTIONS = [
  "¿Cuántos pedidos hay por aprobar?",
  "¿Qué productos están por agotarse?",
  "Resume las ventas de hoy",
  "¿Cómo está la cocina?",
  "¿Cuál es el más vendido?",
];

function makeId(): string {
  return `staff-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function StaffConciergePage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const state = useDemoStore();
  const [messages, setMessages] = useState<StaffMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const inputId = useId();
  const timerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const business = state.businesses.find((item) => item.slug === slug);
  const role = state.session?.businessSlug === slug ? state.session.role : "propietario";
  const products = useMemo(
    () => state.products.filter((product) => product.businessSlug === slug),
    [state.products, slug],
  );
  const orders = useMemo(
    () => state.orders.filter((order) => order.businessSlug === slug),
    [state.orders, slug],
  );
  const metrics = useMemo(
    () => (business ? getBusinessMetrics(business, products, orders, "hoy") : null),
    [business, products, orders],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages.length, thinking]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!business || !metrics) return null;

  const wait = estimateWait(business, orders);
  const lowStock = products.filter(
    (product) =>
      product.available && product.trackStock && product.stock <= product.lowStockThreshold,
  );
  const recentOrders = orders
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);

  function send(rawText: string) {
    const text = rawText.trim();
    if (!text || thinking) return;
    const userMessage: StaffMessage = {
      id: makeId(),
      role: "user",
      text,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setThinking(true);
    timerRef.current = window.setTimeout(() => {
      const fresh = getDemoState();
      const currentBusiness = fresh.businesses.find((item) => item.slug === slug);
      if (!currentBusiness) {
        setThinking(false);
        timerRef.current = null;
        return;
      }
      const reply = respondToStaff({
        text,
        business: currentBusiness,
        products: fresh.products.filter((product) => product.businessSlug === slug),
        categories: fresh.categories.filter((category) => category.businessSlug === slug),
        orders: fresh.orders.filter((order) => order.businessSlug === slug),
        staffName: currentBusiness.staff[role],
        canViewFinancials: role !== "cajero",
      });
      const assistantMessage: StaffMessage = {
        id: makeId(),
        role: "assistant",
        text: reply,
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
      setThinking(false);
      timerRef.current = null;
    }, 520);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-10">
      <header className="space-y-3 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <SignalWave active size="md" />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
              Concierge IA
            </p>
            <h1 className="font-display text-3xl text-fg sm:text-4xl">Asistente operativo</h1>
          </div>
        </div>
        <div className="signal-rule" aria-hidden>
          <span />
        </div>
        <p className="max-w-2xl text-sm text-muted">
          Consulta pedidos, existencias, ventas y carga de cocina de {business.shortName}. El
          asistente lee los datos reales de la tienda; las acciones sensibles se confirman en el
          panel.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-h-[34rem] flex-col overflow-hidden rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
            <div className="flex items-center gap-3">
              <SignalWave active={thinking} size="sm" />
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display text-xl leading-none text-fg">Concierge</p>
                  <Badge tone="accent" className="font-mono text-[10px] uppercase tracking-wider">
                    Operación
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted">Asistente de {business.shortName}</p>
              </div>
            </div>
            {messages.length > 0 ? (
              <Button
                variant="ghost"
                size="md"
                onClick={() => setMessages([])}
                className="px-2.5 text-xs text-muted hover:text-fg"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Nueva
              </Button>
            ) : null}
          </div>

          <div className="scrollbar-none flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2">
            {STAFF_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                disabled={thinking}
                className="min-h-11 shrink-0 rounded-full border border-line bg-surface px-3 text-[11px] text-muted transition-colors hover:border-accent hover:text-fg disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>

          <div
            role="log"
            aria-live="polite"
            aria-label="Conversación con el asistente operativo"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
          >
            {messages.length === 0 && !thinking ? (
              <div className="flex h-full flex-col justify-center gap-4 py-8">
                <div className="space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
                    Pulso de la tienda
                  </p>
                  <p className="font-display text-2xl leading-tight text-fg">
                    Pregunta lo que necesites para tomar decisiones.
                  </p>
                  <p className="max-w-md text-xs leading-relaxed text-muted">
                    Puedo resumir ventas, listar pedidos pendientes, señalar existencias bajas o
                    explicar cómo está la cocina. Nada de esto mueve inventario por sí solo.
                  </p>
                </div>
                <div className="grid gap-2 text-xs text-muted sm:grid-cols-2">
                  <p className="rounded-md border border-line bg-surface-2 p-3">
                    <span className="num text-fg">{metrics.pendingCount}</span> pedido
                    {metrics.pendingCount === 1 ? "" : "s"} por aprobar
                  </p>
                  <p className="rounded-md border border-line bg-surface-2 p-3">
                    <span className="num text-fg">{wait.min}–{wait.max} min</span> de espera en cocina
                  </p>
                  <p className="rounded-md border border-line bg-surface-2 p-3">
                    <span className="num text-fg">
                      {role === "cajero" ? metrics.paidOrders : formatMoney(metrics.revenueCents)}
                    </span>{" "}
                    {role === "cajero" ? "pedidos aprobados hoy" : "aprobados hoy"}
                  </p>
                  <p className="rounded-md border border-line bg-surface-2 p-3">
                    <span className="num text-fg">{lowStock.length}</span> productos con existencia baja
                  </p>
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <div
                key={message.id}
                className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm",
                    message.role === "user"
                      ? "border border-accent-strong/50 bg-surface-2 text-fg"
                      : "border border-line bg-bg text-fg",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-wider text-muted">
                    <span>{message.role === "user" ? "Tú" : "Concierge"}</span>
                    <span>{formatTime(message.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-wrap break-words leading-relaxed">{message.text}</p>
                </div>
              </div>
            ))}

            {thinking ? (
              <div className="flex justify-start">
                <div className="flex items-center gap-3 rounded-lg border border-line bg-bg px-3.5 py-2.5 text-xs text-muted">
                  <SignalWave active size="sm" />
                  <span>Revisando la operación…</span>
                </div>
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <form onSubmit={handleSubmit} className="border-t border-line bg-surface-2 p-3">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor={inputId} className="sr-only">
                  Escribe tu consulta operativa
                </label>
                <input
                  id={inputId}
                  type="text"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  disabled={thinking}
                  maxLength={500}
                  placeholder="Pregunta sobre pedidos, ventas o existencias…"
                  className="min-h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted/70 transition-colors focus:border-accent disabled:opacity-50"
                />
              </div>
              <Button
                type="submit"
                disabled={thinking || draft.trim().length === 0}
                loading={thinking}
                aria-label="Enviar consulta"
              >
                <SendHorizontal className="size-4" aria-hidden />
                <span className="hidden sm:inline">Enviar</span>
              </Button>
            </div>
            <p className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px] text-muted">
              <ShieldCheck className="size-3 text-accent" aria-hidden />
              Solo consulta. Las acciones se confirman en el panel.
            </p>
          </form>
        </div>

        <aside className="space-y-3">
          <Card spotlight={false} className="p-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                Hoy en {business.shortName}
              </p>
              <span className="size-2 animate-pulse-soft rounded-full bg-accent" aria-hidden />
            </div>
            <div className="mt-3 space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted">
                  {role === "cajero" ? "Pedidos aprobados" : "Ventas aprobadas"}
                </span>
                <span className="num text-sm font-semibold text-fg">
                  {role === "cajero" ? metrics.paidOrders : formatMoney(metrics.revenueCents)}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted">Por aprobar</span>
                <span className={`num text-sm font-semibold ${metrics.pendingCount > 0 ? "text-accent" : "text-fg"}`}>
                  {metrics.pendingCount}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted">En preparación</span>
                <span className="num text-sm font-semibold text-fg">{metrics.preparingCount}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted">Espera estimada</span>
                <span className="num text-sm font-semibold text-fg">
                  {wait.min}–{wait.max} min
                </span>
              </div>
            </div>
            <Link
              to={`/panel/${slug}/ordenes?filtro=pendiente`}
              className="mt-4 flex min-h-11 items-center justify-between rounded-md border border-line bg-surface-2 px-3 text-xs text-fg transition-colors hover:border-accent"
            >
              Revisar pedidos pendientes
              <ArrowUpRight className="size-3.5 text-accent" aria-hidden />
            </Link>
          </Card>

          <Card spotlight={false} className="p-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                Existencias bajas
              </p>
              <Badge tone={lowStock.length > 0 ? "warning" : "success"}>{lowStock.length}</Badge>
            </div>
            {lowStock.length === 0 ? (
              <p className="mt-3 text-xs text-muted">Todo el catálogo está en buen nivel.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {lowStock.slice(0, 4).map((product) => (
                  <li key={product.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-fg">{product.name}</span>
                    <span className="num shrink-0 text-accent">{product.stock}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to={`/panel/${slug}/inventario`}
              className="mt-3 inline-flex min-h-11 items-center gap-1 text-xs text-muted hover:text-fg"
            >
              Ir a Inventario
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </Card>

          <Card spotlight={false} className="p-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
              Últimos pedidos
            </p>
            {recentOrders.length === 0 ? (
              <p className="mt-3 text-xs text-muted">Aún no hay pedidos hoy.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {recentOrders.map((order: Order) => (
                  <li key={order.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-fg">
                      #{order.number} · {order.customerName}
                    </span>
                    <span className="num shrink-0 text-muted">{formatMoney(order.totalCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </section>
  );
}
