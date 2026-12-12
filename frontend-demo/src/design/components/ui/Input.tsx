import { useId, type InputHTMLAttributes, type Ref } from "react";
import { cn } from "@/design/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ label, error, hint, className, id, ref, ...rest }: InputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label htmlFor={inputId} className="text-sm text-muted">
          {label}
        </label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        className={cn(
          "min-h-11 w-full rounded-md border bg-surface px-3 text-fg placeholder:text-muted/60 transition-colors focus:border-accent",
          error ? "border-accent-strong" : "border-line",
          className,
        )}
        {...rest}
      />
      {error || hint ? (
        <p id={descId} className={cn("text-xs", error ? "text-accent" : "text-muted")}>
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}
