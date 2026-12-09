import { useCallback, useRef, type HTMLAttributes, type PointerEvent } from "react";
import { cn } from "../../cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Spotlight que sigue al cursor (firma visual). */
  spotlight?: boolean;
}

export function Card({ spotlight = true, className, children, onPointerMove, ...rest }: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const move = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (el && spotlight) {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      }
      onPointerMove?.(e);
    },
    [spotlight, onPointerMove],
  );
  return (
    <div
      ref={ref}
      onPointerMove={move}
      className={cn("group relative overflow-hidden rounded-lg border border-line bg-surface p-5", className)}
      {...rest}
    >
      {spotlight ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: "radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--color-accent) 14%, transparent), transparent 70%)" }}
        />
      ) : null}
      <div className="relative">{children}</div>
    </div>
  );
}
