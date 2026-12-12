import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Overlay } from "./Overlay";
import { scaleIn } from "@/design/motion";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}

const dialogVariants = { ...scaleIn, exit: { opacity: 0, scale: 0.96 } };

export function Dialog({ open, onClose, title, description, children, footer }: DialogProps) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      wrapperClass="fixed inset-0 z-50 flex items-center justify-center p-4"
      panelClass="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-lg border border-line bg-surface p-6 outline-none"
      panelVariants={dialogVariants}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl text-fg">{title}</h2>
          {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
      {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
    </Overlay>
  );
}
