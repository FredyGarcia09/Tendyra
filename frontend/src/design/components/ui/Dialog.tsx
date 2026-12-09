import type { ReactNode } from "react";
import { Overlay } from "./Overlay";
import { scaleIn } from "../../motion";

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
      panelClass="relative w-full max-w-md rounded-lg border border-line bg-surface p-6 outline-none"
      panelVariants={dialogVariants}
    >
      <h2 className="font-display text-2xl">{title}</h2>
      {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
      {footer ? <div className="mt-6 flex justify-end gap-2">{footer}</div> : null}
    </Overlay>
  );
}
