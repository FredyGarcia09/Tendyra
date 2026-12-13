import { Briefcase, Flame, Shirt, ShoppingBag, Store, type LucideIcon } from "lucide-react";
import { cn } from "@/design/cn";

const BUSINESS_ICONS: Record<string, LucideIcon> = {
  food: Flame,
  retail: ShoppingBag,
  apparel: Shirt,
  services: Briefcase,
  other: Store,
};

function deriveMonogram(monogram?: string | null, name?: string): string {
  const cleanMono = monogram?.trim();
  if (cleanMono) return cleanMono.slice(0, 3).toUpperCase();
  const cleanName = name?.trim();
  if (!cleanName) return "TN";
  const parts = cleanName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return cleanName.slice(0, 2).toUpperCase();
}

export interface StoreMarkProps {
  businessType?: string;
  monogram?: string | null;
  name?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function StoreMark({ businessType = "other", monogram, name, size = "md", className }: StoreMarkProps) {
  const Icon = BUSINESS_ICONS[businessType] ?? Store;
  const code = deriveMonogram(monogram, name);
  const box = size === "sm" ? "size-10 rounded-md" : size === "lg" ? "size-20 rounded-lg" : "size-14 rounded-lg";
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
        <span className="absolute right-1.5 bottom-1 font-mono text-[9px] tracking-widest text-muted">{code}</span>
      ) : null}
    </span>
  );
}
