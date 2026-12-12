import { cn } from "@/design/cn";

export interface SignalWaveProps {
  active?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const bars = [
  { height: "h-2.5", delay: "0ms" },
  { height: "h-4", delay: "140ms" },
  { height: "h-5", delay: "280ms" },
  { height: "h-3.5", delay: "420ms" },
  { height: "h-2", delay: "560ms" },
] as const;

/** Emblema de señal del Concierge. Solo anima transform/opacity. */
export function SignalWave({ active = false, size = "md", className }: SignalWaveProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex items-center justify-center gap-0.5 rounded-full border border-accent-strong/60 bg-surface-2",
        size === "sm" ? "size-8 px-1.5" : size === "lg" ? "size-12 px-2.5" : "size-10 px-2",
        className,
      )}
    >
      {bars.map((bar, index) => (
        <span
          key={index}
          style={active ? { animationDelay: bar.delay } : undefined}
          className={cn(
            "w-0.5 origin-center rounded-full bg-accent transition-transform duration-200",
            bar.height,
            active ? "animate-wave" : "scale-y-75 opacity-85",
          )}
        />
      ))}
    </span>
  );
}
