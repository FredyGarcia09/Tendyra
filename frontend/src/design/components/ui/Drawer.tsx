import type { ReactNode } from "react";
import { Overlay } from "./Overlay";
import { slideRight, slideUp } from "../../motion";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** `right` en escritorio, `bottom` como hoja en móvil. */
  side?: "right" | "bottom";
  children?: ReactNode;
}

export function Drawer({ open, onClose, title, side = "right", children }: DrawerProps) {
  const right = side === "right";
  return (
    <Overlay
      open={open}
      onClose={onClose}
      title={title}
      wrapperClass={`fixed inset-0 z-50 flex ${right ? "justify-end" : "items-end"}`}
      panelClass={
        right
          ? "relative h-full w-full max-w-md overflow-y-auto border-l border-line bg-surface p-6 outline-none"
          : "relative max-h-[85dvh] w-full overflow-y-auto rounded-t-xl border-t border-line bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none"
      }
      panelVariants={right ? slideRight : slideUp}
    >
      <h2 className="mb-4 font-display text-2xl">{title}</h2>
      {children}
    </Overlay>
  );
}
