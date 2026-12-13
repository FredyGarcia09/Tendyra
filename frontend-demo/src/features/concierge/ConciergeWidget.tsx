import { useState } from "react";
import { MessageSquareText } from "lucide-react";
import { Button, Drawer, toast } from "@/design/components/ui";
import type { Business, Order } from "@/data/types";
import { ConciergeChat } from "./ConciergeChat";
import { SignalWave } from "./SignalWave";

export interface ConciergeWidgetProps {
  business: Business;
  initialOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function ConciergeWidget({
  business,
  initialOpen = false,
  open: controlledOpen,
  onOpenChange,
}: ConciergeWidgetProps) {
  const [internalOpen, setInternalOpen] = useState(initialOpen);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  function handleOrderCreated(order: Order) {
    toast.success(
      `Pedido #${order.number} enviado a ${business.shortName}. La sucursal debe confirmarlo.`,
    );
  }

  return (
    <>
      <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setOpen(true)}
          aria-label={`Abrir el Concierge de ${business.name}`}
          className="min-h-12 rounded-full border-accent-strong/80 bg-surface pr-4 pl-2.5 shadow-2xl hover:border-accent"
        >
          <SignalWave size="sm" />
          <span className="text-sm font-medium text-fg">Concierge</span>
          <MessageSquareText className="size-3.5 text-accent" aria-hidden />
        </Button>
      </div>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={`Concierge · ${business.shortName}`}
        side="right"
      >
        <ConciergeChat
          business={business}
          compact
          showHeader={false}
          onOrderCreated={handleOrderCreated}
          className="h-[min(68dvh,36rem)] rounded-none border-0"
        />
      </Drawer>
    </>
  );
}
