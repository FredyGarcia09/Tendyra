import { Badge, type BadgeTone } from "@/design/components/ui";
import {
  ORDER_CHANNEL_LABELS,
  ORDER_STATUS_LABELS,
  type OrderChannel,
  type OrderStatus,
} from "@/data/types";

const statusTones: Record<OrderStatus, BadgeTone> = {
  pendiente: "warning",
  en_preparacion: "accent",
  lista: "info",
  entregada: "success",
  cancelada: "neutral",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={statusTones[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

const channelTones: Record<OrderChannel, BadgeTone> = {
  catalogo: "neutral",
  concierge: "accent",
  mostrador: "info",
  whatsapp: "neutral",
};

export function ChannelBadge({ channel }: { channel: OrderChannel }) {
  return <Badge tone={channelTones[channel]}>{ORDER_CHANNEL_LABELS[channel]}</Badge>;
}
