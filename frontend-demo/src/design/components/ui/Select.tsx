import { useId, type Ref, type SelectHTMLAttributes } from "react";
import { cn } from "@/design/cn";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLSelectElement>;
}

export function Select({ label, error, hint, className, id, ref, children, ...rest }: SelectProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const descId = `${fieldId}-desc`;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label htmlFor={fieldId} className="text-sm text-muted">
          {label}
        </label>
      ) : null}
      <select
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        className={cn(
          "min-h-11 w-full rounded-md border bg-surface px-3 text-sm text-fg transition-colors focus:border-accent",
          error ? "border-accent-strong" : "border-line",
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      {error || hint ? (
        <p id={descId} className={cn("text-xs", error ? "text-accent" : "text-muted")}>
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}
