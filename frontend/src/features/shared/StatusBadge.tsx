import { Badge, type BadgeTone } from "@/design/components/ui";

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  preparing: "En preparación",
  ready: "Lista",
  completed: "Completada",
  cancelled: "Cancelada",
};

const ORDER_STATUS_TONES: Record<string, BadgeTone> = {
  pending: "warning",
  confirmed: "info",
  preparing: "accent",
  ready: "info",
  completed: "success",
  cancelled: "neutral",
};

export function OrderStatusBadge({ status }: { status: string }) {
  const label = ORDER_STATUS_LABELS[status] ?? status;
  const tone = ORDER_STATUS_TONES[status] ?? "neutral";
  return <Badge tone={tone}>{label}</Badge>;
}

const CHANNEL_LABELS: Record<string, string> = {
  pos: "Mostrador",
  web: "Catálogo web",
  concierge: "Concierge",
  whatsapp: "WhatsApp",
  voice: "Voz",
  app: "App",
};

const CHANNEL_TONES: Record<string, BadgeTone> = {
  pos: "info",
  web: "neutral",
  concierge: "accent",
  whatsapp: "neutral",
  voice: "accent",
  app: "neutral",
};

export function ChannelBadge({ channel }: { channel: string }) {
  const label = CHANNEL_LABELS[channel] ?? channel;
  const tone = CHANNEL_TONES[channel] ?? "neutral";
  return <Badge tone={tone}>{label}</Badge>;
}
