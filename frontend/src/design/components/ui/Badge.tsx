import type { HTMLAttributes } from "react";
import { cn } from "../../cn";

type Tone = "neutral" | "accent" | "success" | "warning";

const tones: Record<Tone, string> = {
  neutral: "border-line text-muted",
  accent: "border-accent-strong text-accent",
  success: "border-graphite-400 text-graphite-100",
  warning: "border-graphite-300 text-bone-50",
};

export function Badge({ tone = "neutral", className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}
      {...rest}
    />
  );
}
