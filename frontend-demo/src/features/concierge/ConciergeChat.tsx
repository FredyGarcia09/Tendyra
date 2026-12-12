import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { RotateCcw, SendHorizontal } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/design/cn";
import { fadeUp } from "@/design/motion";
import { Badge, Button } from "@/design/components/ui";
import { appendChatMessage, getChat, getDemoState, resetChat, setChatMemory, useDemoStore } from "@/data/store";
import type { Business, Order } from "@/data/types";
import { formatTime } from "@/lib/date";
import { customerSuggestions, respondToCustomer } from "./engine";
import { SignalWave } from "./SignalWave";

export interface ConciergeChatProps {
  business: Business;
  compact?: boolean;
  showHeader?: boolean;
  className?: string;
  onOrderCreated?: (order: Order) => void;
}

export function ConciergeChat({
  business,
  compact = false,
  showHeader = true,
  className,
  onOrderCreated,
}: ConciergeChatProps) {
  const state = useDemoStore();
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const inputId = useId();
  const listEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  const thread = state.chats[business.slug];
  const messages = thread?.messages ?? [];
  const memory = thread?.memory ?? { stage: "idle" as const, draft: null, lastOrderNumber: null };

  const products = useMemo(
    () => state.products.filter((product) => product.businessSlug === business.slug),
    [state.products, business.slug],
  );
  const suggestions = customerSuggestions(business, products, memory);

  useEffect(() => {
    const end = listEndRef.current;
    if (end && typeof end.scrollIntoView === "function") {
      end.scrollIntoView({ behavior: "auto" });
    }
  }, [messages.length, thinking]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function send(rawText: string) {
    const text = rawText.trim();
    if (!text || thinking) return;
    appendChatMessage(business.slug, "cliente", text);
    setDraft("");
    setThinking(true);

    timerRef.current = window.setTimeout(() => {
      const fresh = getDemoState();
      const currentBusiness =
        fresh.businesses.find((item) => item.slug === business.slug) ?? business;
      const currentThread = getChat(business.slug);
      const result = respondToCustomer({
        text,
        business: currentBusiness,
        products: fresh.products.filter((product) => product.businessSlug === business.slug),
        categories: fresh.categories.filter(
          (category) => category.businessSlug === business.slug,
        ),
        orders: fresh.orders.filter((order) => order.businessSlug === business.slug),
        memory: currentThread.memory,
      });
      appendChatMessage(business.slug, "concierge", result.reply);
      setChatMemory(business.slug, result.memory);
      if (result.createdOrder) onOrderCreated?.(result.createdOrder);
      setThinking(false);
      timerRef.current = null;
    }, 620);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-lg border border-line bg-surface text-fg",
        compact ? "h-[min(72dvh,38rem)]" : "min-h-[34rem]",
        className,
      )}
    >
      {showHeader ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <SignalWave active={thinking} size="sm" />
            <div>
              <div className="flex items-center gap-2">
                <p className="font-display text-xl leading-none text-fg">Concierge</p>
                <Badge tone="accent" className="font-mono text-[10px] uppercase tracking-wider">
                  En línea
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted">Asistente de {business.shortName}</p>
            </div>
          </div>
          {messages.length > 0 ? (
            <Button
              variant="ghost"
              size="md"
              onClick={() => resetChat(business.slug)}
              aria-label="Iniciar una conversación nueva"
              className="px-2.5 text-xs text-muted hover:text-fg"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Nueva
            </Button>
          ) : null}
        </header>
      ) : null}

      <div
        role="log"
        aria-live="polite"
        aria-label="Conversación con el Concierge"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 && !thinking ? (
          <div className="flex h-full flex-col justify-center gap-5 py-4">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-widest text-accent">
                Atención directa
              </p>
              <p className="font-display text-2xl leading-tight text-fg">
                Pregunta por el menú, tu pedido o el tiempo de entrega.
              </p>
              <p className="text-xs leading-relaxed text-muted">
                Conozco el catálogo de {business.name}, sus precios y lo que está pasando en
                cocina. También puedo tomar tu pedido.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="min-h-11 rounded-md border border-line bg-surface-2 px-3 py-2 text-left text-xs text-fg transition-colors hover:border-accent"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((message) => (
          <motion.div
            key={message.id}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className={cn("flex", message.role === "cliente" ? "justify-end" : "justify-start")}
          >
            <div
              className={cn(
                "max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm",
                message.role === "cliente"
                  ? "border border-accent-strong/50 bg-surface-2 text-fg"
                  : "border border-line bg-bg text-fg",
              )}
            >
              <div className="mb-1 flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-wider text-muted">
                <span>{message.role === "cliente" ? "Tú" : "Concierge"}</span>
                <span>{formatTime(message.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap break-words leading-relaxed">{message.text}</p>
            </div>
          </motion.div>
        ))}

        {thinking ? (
          <div className="flex justify-start" role="status" aria-label="El Concierge está escribiendo">
            <div className="flex items-center gap-3 rounded-lg border border-line bg-bg px-3.5 py-2.5 text-xs text-muted">
              <SignalWave active size="sm" />
              <span>Revisando el catálogo y la cocina…</span>
            </div>
          </div>
        ) : null}

        <div ref={listEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-line bg-surface-2 p-3">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label htmlFor={inputId} className="sr-only">
              Escribe tu mensaje para el Concierge
            </label>
            <input
              id={inputId}
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={thinking}
              maxLength={800}
              placeholder="Escribe tu consulta…"
              className="min-h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted/70 transition-colors focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <Button
            type="submit"
            disabled={thinking || draft.trim().length === 0}
            loading={thinking}
            aria-label="Enviar mensaje"
            className="shrink-0"
          >
            <SendHorizontal className="size-4" aria-hidden />
            <span className="hidden sm:inline">Enviar</span>
          </Button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] text-muted">
            Respuestas basadas en el catálogo y los pedidos de esta sucursal.
          </p>
          {!showHeader && messages.length > 0 ? (
            <button
              type="button"
              onClick={() => resetChat(business.slug)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded px-1.5 font-mono text-[10px] text-muted transition-colors hover:text-fg"
            >
              <RotateCcw className="size-3" aria-hidden />
              Nueva
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
