import { useCallback, useRef, type HTMLAttributes, type PointerEvent } from "react";
import { cn } from "@/design/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  spotlight?: boolean;
}

export function Card({ spotlight = true, className, children, onPointerMove, ...rest }: CardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const move = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const element = ref.current;
      if (element && spotlight) {
        const rect = element.getBoundingClientRect();
        element.style.setProperty("--mx", `${event.clientX - rect.left}px`);
        element.style.setProperty("--my", `${event.clientY - rect.top}px`);
      }
      onPointerMove?.(event);
    },
    [spotlight, onPointerMove],
  );

  return (
    <div
      ref={ref}
      onPointerMove={move}
      className={cn(
        "group relative overflow-hidden rounded-lg border border-line bg-surface p-5",
        className,
      )}
      {...rest}
    >
      {spotlight ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--color-accent) 13%, transparent), transparent 70%)",
          }}
        />
      ) : null}
      <div className="relative">{children}</div>
    </div>
  );
}
