import { useState } from "react";
import { MessageSquareText, X } from "lucide-react";
import { useInRouterContext, useSearchParams } from "react-router";
import { Button, Drawer } from "@/design/components/ui";
import { ConciergeChat } from "./ConciergeChat";
import { SignalWave } from "./SignalWave";

export interface ConciergeWidgetProps {
  slug: string;
  storeName?: string;
  businessType?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function readWindowConciergeParam(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("concierge") === "1";
}

function RouterConciergeWidget(props: ConciergeWidgetProps) {
  const [searchParams] = useSearchParams();
  const urlRequested = searchParams.get("concierge") === "1";
  return <ConciergeWidgetView {...props} urlRequested={urlRequested} />;
}

/** Botón flotante + Drawer del Concierge contextualizado a una tienda pública. */
export function ConciergeWidget(props: ConciergeWidgetProps) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RouterConciergeWidget {...props} />;
  }
  return <ConciergeWidgetView {...props} urlRequested={readWindowConciergeParam()} />;
}

function ConciergeWidgetView({
  slug,
  storeName,
  businessType,
  open: controlledOpen,
  onOpenChange,
  urlRequested,
}: ConciergeWidgetProps & { urlRequested: boolean }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [dismissedUrlOpen, setDismissedUrlOpen] = useState(false);

  const uncontrolledOpen = internalOpen || (urlRequested && !dismissedUrlOpen);
  const open = controlledOpen ?? uncontrolledOpen;

  function handleOpen() {
    if (onOpenChange) {
      onOpenChange(true);
    } else {
      setInternalOpen(true);
    }
  }

  function handleClose() {
    if (onOpenChange) {
      onOpenChange(false);
    } else {
      setInternalOpen(false);
      if (urlRequested) setDismissedUrlOpen(true);
    }
  }

  return (
    <>
      <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
        <Button
          type="button"
          variant="secondary"
          onClick={handleOpen}
          aria-label="Abrir Concierge de la tienda"
          className="min-h-12 rounded-full border-accent-strong/80 bg-surface pr-4 pl-2.5 shadow-lg hover:border-accent"
        >
          <SignalWave size="sm" />
          <span className="text-sm font-medium text-fg">Concierge</span>
          <MessageSquareText className="size-3.5 text-accent" aria-hidden />
        </Button>
      </div>

      <Drawer
        open={open}
        onClose={handleClose}
        title={storeName ? `Concierge · ${storeName}` : "Concierge"}
        side="right"
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="font-mono text-xs uppercase tracking-widest text-accent">
            {storeName ? storeName : `Tienda ${slug}`}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClose}
            aria-label="Cerrar Concierge"
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        <ConciergeChat
          scope={{ kind: "public", slug, storeName, businessType }}
          compact
          showHeader={false}
          className="h-[min(68dvh,36rem)] rounded-none border-0"
        />
      </Drawer>
    </>
  );
}
