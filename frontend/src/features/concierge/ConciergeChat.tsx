import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { SendHorizontal, RotateCcw, WifiOff } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/design/cn";
import { fadeUp } from "@/design/motion";
import { Badge, Button } from "@/design/components/ui";
import { ApiError, NetworkError, api } from "@/lib/api";
import { OfflineBadge } from "@/pwa/OfflineBadge";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";
import { SignalWave } from "./SignalWave";
import { selectConciergeSession, useConciergeStore } from "./conciergeStore";
import type { AiChatRequest, AiChatResponse, ChatMessage, ConciergeScope } from "./types";

export interface ConciergeChatProps {
  scope: ConciergeScope;
  className?: string;
  /** Altura del área de mensajes (útil dentro de Drawer vs vista completa). */
  compact?: boolean;
}

const STAFF_SUGGESTIONS = [
  "¿Qué productos están por agotarse?",
  "Resume las categorías activas del catálogo",
  "¿Cómo registro un ajuste de inventario?",
] as const;

const PUBLIC_SUGGESTIONS = [
  "¿Qué productos recomiendas hoy?",
  "¿Tienen opciones económicas?",
  "¿Cuáles son las categorías disponibles?",
] as const;

function makeId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function ConciergeChat({ scope, className, compact = false }: ConciergeChatProps) {
  const online = useOnlineStatus();
  const sessions = useConciergeStore((s) => s.sessions);
  const appendExchange = useConciergeStore((s) => s.appendExchange);
  const resetSession = useConciergeStore((s) => s.resetSession);
  const { conversationId, messages } = selectConciergeSession(sessions, scope);

  const [draft, setDraft] = useState("");
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<{ kind: "rate_limit" | "offline" | "error"; text: string } | null>(
    null,
  );
  const inputId = useId();
  const listEndRef = useRef<HTMLDivElement>(null);

  const isLoading = pendingUserText !== null;
  const suggestions = scope.kind === "staff" ? STAFF_SUGGESTIONS : PUBLIC_SUGGESTIONS;
  const contextLabel =
    scope.kind === "staff"
      ? "Asistente operativo"
      : scope.storeName
        ? `Asistente de ${scope.storeName}`
        : "Asistente de tienda";

  useEffect(() => {
    const el = listEndRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "auto" });
    }
  }, [messages.length, isLoading]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    if (!online) {
      setErrorBanner({
        kind: "offline",
        text: "Concierge requiere conexión a internet para responder.",
      });
      return;
    }

    setErrorBanner(null);
    setPendingUserText(trimmed);
    setDraft("");

    const endpoint =
      scope.kind === "staff" ? "/ai/chat" : `/public/stores/${encodeURIComponent(scope.slug)}/ai/chat`;
    const payload: AiChatRequest = conversationId
      ? { message: trimmed, conversation_id: conversationId }
      : { message: trimmed };

    try {
      const res = await api.post<AiChatResponse>(endpoint, payload);
      const now = new Date().toISOString();
      const userMsg: ChatMessage = {
        id: makeId(),
        role: "user",
        content: trimmed,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: makeId(),
        role: "assistant",
        content: res.reply,
        createdAt: now,
      };
      appendExchange(scope, userMsg, assistantMsg, res.conversation_id);
      setPendingUserText(null);
    } catch (err) {
      setPendingUserText(null);
      setDraft((prev) => (prev.trim() ? prev : trimmed));

      if (err instanceof ApiError && err.status === 429) {
        setErrorBanner({
          kind: "rate_limit",
          text: "Demasiadas consultas en poco tiempo (límite temporal alcanzado). Espera unos segundos e intenta de nuevo.",
        });
        return;
      }

      if (err instanceof NetworkError || !navigator.onLine) {
        setErrorBanner({
          kind: "offline",
          text: "Sin conexión. Concierge requiere internet para responder.",
        });
        return;
      }

      if (err instanceof ApiError) {
        setErrorBanner({
          kind: "error",
          text: err.problem.detail ?? err.problem.title ?? "No se pudo obtener respuesta del Concierge.",
        });
        return;
      }

      setErrorBanner({
        kind: "error",
        text: "Ocurrió un error inesperado al consultar al Concierge.",
      });
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendMessage(draft);
  }

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-lg border border-line bg-surface text-fg",
        compact ? "h-[min(70dvh,36rem)]" : "min-h-[32rem]",
        className,
      )}
    >
      {/* Cabecera de señal */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
        <div className="flex items-center gap-3">
          <SignalWave active={isLoading} size="sm" />
          <div>
            <div className="flex items-center gap-2">
              <p className="font-display text-xl leading-none text-fg">Concierge</p>
              <Badge tone="accent" className="font-mono text-[10px] uppercase tracking-wider">
                Señal activa
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted">{contextLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <OfflineBadge />
          {messages.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => {
                resetSession(scope);
                setErrorBanner(null);
              }}
              aria-label="Iniciar nueva conversación"
              className="px-2.5 text-xs text-muted hover:text-fg"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              <span>Nueva</span>
            </Button>
          ) : null}
        </div>
      </header>

      {/* Aviso explícito de modo sin conexión */}
      {!online ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 border-b border-accent-strong/40 bg-surface-2 px-4 py-2.5 text-xs text-fg"
        >
          <WifiOff className="size-4 shrink-0 text-accent" aria-hidden />
          <span>Concierge requiere conexión a internet para consultar el catálogo y responder.</span>
        </div>
      ) : null}

      {/* Historial de mensajes (render estricto como texto plano) */}
      <div
        role="log"
        aria-live="polite"
        aria-label="Mensajes del Concierge"
        className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 && !pendingUserText ? (
          <div className="flex h-full flex-col justify-center space-y-4 py-4">
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-widest text-accent">Canal directo</p>
              <p className="font-display text-2xl text-fg">
                {scope.kind === "staff"
                  ? "Consulta inventario, catálogo y operación."
                  : "Pregunta por productos, precios o disponibilidad."}
              </p>
              <p className="text-xs text-muted">
                Todas las respuestas se muestran como texto plano verificado contra el catálogo del negocio.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={!online || isLoading}
                  onClick={() => void sendMessage(suggestion)}
                  className="min-h-11 rounded-md border border-line bg-surface-2 px-3 py-2 text-left text-xs text-fg transition-colors hover:border-accent disabled:pointer-events-none disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}
          >
            <div
              className={cn(
                "max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm",
                msg.role === "user"
                  ? "border border-accent-strong/50 bg-surface-2 text-fg"
                  : "border border-line bg-bg text-fg",
              )}
            >
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted">
                {msg.role === "user" ? "Tú" : "Concierge"}
              </p>
              <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
            </div>
          </motion.div>
        ))}

        {pendingUserText ? (
          <>
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-lg border border-accent-strong/50 bg-surface-2 px-3.5 py-2.5 text-sm text-fg">
                <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted">Tú</p>
                <p className="whitespace-pre-wrap break-words leading-relaxed">{pendingUserText}</p>
              </div>
            </div>
            <div className="flex justify-start" role="status" aria-label="Concierge escribiendo respuesta">
              <div className="flex items-center gap-3 rounded-lg border border-line bg-bg px-3.5 py-2.5 text-xs text-muted">
                <SignalWave active size="sm" />
                <span>Consultando catálogo…</span>
              </div>
            </div>
          </>
        ) : null}

        <div ref={listEndRef} />
      </div>

      {/* Banner de error / rate-limit */}
      {errorBanner ? (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-md border border-accent-strong bg-surface-2 px-3 py-2 text-xs text-fg"
        >
          <p className="font-medium text-accent">
            {errorBanner.kind === "rate_limit"
              ? "Límite de consultas (429)"
              : errorBanner.kind === "offline"
                ? "Sin conexión"
                : "No se pudo completar la consulta"}
          </p>
          <p className="mt-0.5 text-muted">{errorBanner.text}</p>
        </div>
      ) : null}

      {/* Entrada de texto */}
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
              onChange={(e) => setDraft(e.target.value)}
              disabled={!online || isLoading}
              maxLength={1000}
              placeholder={online ? "Escribe tu consulta…" : "Requiere conexión a internet"}
              className="min-h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted/70 transition-colors focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <Button
            type="submit"
            disabled={!online || isLoading || draft.trim().length === 0}
            loading={isLoading}
            aria-label="Enviar mensaje"
            className="shrink-0"
          >
            <SendHorizontal className="size-4" aria-hidden />
            <span className="hidden sm:inline">Enviar</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
