import type { HTMLAttributes } from "react";
import { cn } from "@/design/cn";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line bg-surface-2/40 text-muted",
  accent: "border-accent-strong/70 bg-accent/5 text-accent",
  success: "border-graphite-300/50 bg-graphite-600/30 text-bone-50",
  warning: "border-signal-400/60 bg-signal-400/5 text-signal-400",
  info: "border-graphite-500 bg-surface-2 text-graphite-200",
};

export function Badge({
  tone = "neutral",
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        tones[tone],
        className,
      )}
      {...rest}
    />
  );
}
