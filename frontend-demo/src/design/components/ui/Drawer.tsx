import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Overlay } from "./Overlay";
import { slideRight, slideUp } from "@/design/motion";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: "right" | "bottom";
  children?: ReactNode;
  footer?: ReactNode;
}

export function Drawer({ open, onClose, title, side = "right", children, footer }: DrawerProps) {
  const right = side === "right";
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      wrapperClass={`fixed inset-0 z-50 flex ${right ? "justify-end" : "items-end"}`}
      panelClass={
        right
          ? "relative flex h-full w-full max-w-md flex-col border-l border-line bg-surface outline-none"
          : "relative flex max-h-[88dvh] w-full flex-col rounded-t-xl border-t border-line bg-surface outline-none"
      }
      panelVariants={right ? slideRight : slideUp}
    >
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-6 py-4">
        <h2 className="font-display text-2xl text-fg">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="-mr-2 inline-flex size-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {footer ? (
        <div className="shrink-0 border-t border-line bg-surface-2 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      ) : null}
    </Overlay>
  );
}
