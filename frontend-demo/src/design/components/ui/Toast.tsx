import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import { cn } from "@/design/cn";
import {
  dismissToast,
  getToasts,
  subscribeToasts,
  type ToastTone,
} from "./toastStore";

const tones: Record<ToastTone, string> = {
  info: "border-line",
  success: "border-graphite-300/60",
  error: "border-accent-strong",
};

const icons: Record<ToastTone, typeof Info> = {
  info: Info,
  success: Check,
  error: AlertTriangle,
};

export function Toaster() {
  const items = useSyncExternalStore(subscribeToasts, getToasts, getToasts);
  return (
    <div
      role="region"
      aria-label="Notificaciones"
      className="pointer-events-none fixed top-16 right-4 z-[80] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 md:top-20"
    >
      <AnimatePresence>
        {items.map((item) => {
          const Icon = icons[item.tone];
          return (
            <motion.div
              key={item.id}
              layout
              role={item.tone === "error" ? "alert" : "status"}
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-md border bg-surface-2 px-4 py-3 text-sm shadow-xl",
                tones[item.tone],
              )}
            >
              <Icon
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  item.tone === "error" ? "text-accent" : "text-graphite-200",
                )}
                aria-hidden
              />
              <span className="flex-1 text-fg">{item.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Cerrar notificación"
                className="inline-flex size-11 -mt-1 -mr-2 items-center justify-center rounded text-muted hover:text-fg"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
