import { useId, type Ref, type TextareaHTMLAttributes } from "react";
import { cn } from "@/design/cn";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ label, error, hint, className, id, ref, ...rest }: TextareaProps) {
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
      <textarea
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        className={cn(
          "w-full rounded-md border bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted/60 transition-colors focus:border-accent",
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
