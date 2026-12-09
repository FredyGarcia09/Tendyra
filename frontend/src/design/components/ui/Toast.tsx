import { AnimatePresence, motion } from "motion/react";
import { cn } from "../../cn";
import { useToasts, type ToastTone } from "./toastStore";

const tones: Record<ToastTone, string> = {
  info: "border-line",
  success: "border-graphite-400",
  error: "border-accent-strong",
};

/** Montar una vez en el layout raíz. Texto siempre plano. */
export function Toaster() {
  const items = useToasts((s) => s.items);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div
      role="region"
      aria-label="Notificaciones"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6"
    >
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            layout
            role={t.tone === "error" ? "alert" : "status"}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className={cn("pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border bg-surface-2 px-4 py-3 text-sm", tones[t.tone])}
          >
            <span className="flex-1">{t.message}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Cerrar notificación" className="min-h-6 text-muted hover:text-fg">
              ✕
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
