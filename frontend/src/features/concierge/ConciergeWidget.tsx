import { useState } from "react";
import { X } from "lucide-react";
import { Button, Drawer } from "@/design/components/ui";
import { ConciergeChat } from "./ConciergeChat";
import { SignalWave } from "./SignalWave";

export interface ConciergeWidgetProps {
  slug: string;
  storeName?: string;
}

/** Botón flotante + Drawer del Concierge contextualizado a una tienda pública. */
export function ConciergeWidget({ slug, storeName }: ConciergeWidgetProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setOpen(true)}
          aria-label="Abrir Concierge de la tienda"
          className="min-h-12 rounded-full border-accent-strong/80 bg-surface pr-4 pl-2.5 shadow-lg hover:border-accent"
        >
          <SignalWave size="sm" />
          <span className="text-sm font-medium text-fg">Concierge</span>
        </Button>
      </div>

      <Drawer open={open} onClose={() => setOpen(false)} title="Concierge" side="right">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            {storeName ? storeName : `Tienda ${slug}`}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setOpen(false)}
            aria-label="Cerrar Concierge"
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        <ConciergeChat scope={{ kind: "public", slug, storeName }} compact />
      </Drawer>
    </>
  );
}
