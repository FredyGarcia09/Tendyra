import type { HTMLAttributes } from "react";
import { cn } from "../../cn";

export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-surface-2", className)} {...rest} />;
}
