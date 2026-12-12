import { Coffee, Flame, Pizza, Shirt } from "lucide-react";
import { cn } from "@/design/cn";
import type { Business, BusinessKind } from "@/data/types";

const icons: Record<BusinessKind, typeof Pizza> = {
  pizzeria: Pizza,
  taqueria: Flame,
  cafeteria: Coffee,
  boutique: Shirt,
};

export function StoreMark({
  business,
  size = "md",
  className,
}: {
  business: Business;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const Icon = icons[business.kind];
  const box =
    size === "sm" ? "size-10 rounded-md" : size === "lg" ? "size-20 rounded-lg" : "size-14 rounded-lg";
  const icon = size === "sm" ? "size-4" : size === "lg" ? "size-7" : "size-5";
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-line bg-surface-2 text-fg",
        box,
        className,
      )}
      aria-hidden
    >
      <span
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 25% 15%, color-mix(in oklab, var(--color-accent) 22%, transparent), transparent 65%)",
        }}
      />
      <Icon className={cn("relative text-accent", icon)} />
      {size !== "sm" ? (
        <span className="absolute right-1.5 bottom-1 font-mono text-[9px] tracking-widest text-muted">
          {business.monogram}
        </span>
      ) : null}
    </span>
  );
}
