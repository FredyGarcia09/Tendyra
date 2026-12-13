import { useState, type FormEvent } from "react";
import { Clock3, Search, Store, Truck, WifiOff } from "lucide-react";
import { Badge, Button, Dialog, Input } from "@/design/components/ui";
import { OrderStatusBadge } from "@/features/shared/StatusBadge";
import { ApiError, NetworkError, api } from "@/lib/api";
import { formatDateTime } from "@/lib/date";
import { formatMoney } from "@/lib/money";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";
import type { PublicOrder } from "./types";

export interface OrderLookupDialogProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  storeName: string;
  currency: string;
}

const STATUS_HELP: Record<string, string> = {
  pending: "La sucursal revisará y confirmará tu pedido en breve.",
  confirmed: "Tu pedido fue confirmado por la sucursal.",
  preparing: "Tu pedido ya está en preparación.",
  ready: "Tu pedido está listo.",
  completed: "Pedido entregado. ¡Gracias por tu compra!",
  cancelled: "Este pedido fue cancelado.",
};

export function OrderLookupDialog({
  open,
  onClose,
  slug,
  storeName,
  currency,
}: OrderLookupDialogProps) {
  const online = useOnlineStatus();
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ number?: string; phone?: string }>({});
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicOrder | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedNumber = orderNumber.trim().replace(/^#/, "");
    const parsedNumber = Number.parseInt(cleanedNumber, 10);
    const phoneDigits = phone.replace(/\D/g, "");

    const nextErrors: { number?: string; phone?: string } = {};
    if (!/^\d+$/.test(cleanedNumber) || !Number.isFinite(parsedNumber) || parsedNumber <= 0) {
      nextErrors.number = "Ingresa el número de pedido (ej. 42).";
    }
    if (phoneDigits.length < 4) {
      nextErrors.phone = "Ingresa al menos los últimos 4 dígitos de tu teléfono.";
    }

    if (nextErrors.number || nextErrors.phone) {
      setFieldErrors(nextErrors);
      setResult(null);
      setLookupError(null);
      return;
    }

    if (!online) {
      setFieldErrors({});
      setLookupError("Necesitas conexión a internet para consultar el estado de tu pedido.");
      return;
    }

    setFieldErrors({});
    setLookupError(null);
    setLoading(true);

    try {
      const order = await api.get<PublicOrder>(
        `/public/stores/${encodeURIComponent(slug)}/orders/lookup`,
        {
          number: parsedNumber,
          phone: phoneDigits,
        },
      );
      setResult(order);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError && err.status === 404) {
        setLookupError(
          "No encontramos un pedido que coincida con ese número y teléfono. Revisa tu ticket e intenta de nuevo.",
        );
      } else if (err instanceof ApiError && err.status === 429) {
        setLookupError(
          "Realizaste demasiadas consultas en poco tiempo. Espera unos segundos e intenta de nuevo.",
        );
      } else if (err instanceof NetworkError || !navigator.onLine) {
        setLookupError("Sin conexión. Conéctate a internet para consultar tu pedido.");
      } else if (err instanceof ApiError) {
        setLookupError(err.problem.detail ?? err.problem.title ?? "No pudimos consultar ese pedido.");
      } else {
        setLookupError("Ocurrió un error inesperado al consultar tu pedido.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setOrderNumber("");
    setPhone("");
    setFieldErrors({});
    setLookupError(null);
    setResult(null);
    onClose();
  }

  const isDelivery = result?.fulfillment_type === "delivery";
  const showDeliveryFee =
    result !== null &&
    typeof result.delivery_fee_cents === "number" &&
    (isDelivery || result.delivery_fee_cents > 0);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Consultar pedido"
      description={`Consulta segura con número de pedido y teléfono en ${storeName}.`}
      footer={
        <Button type="button" variant="secondary" onClick={handleClose}>
          Listo
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Número de pedido"
            inputMode="numeric"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="Ej. 42"
            error={fieldErrors.number}
          />
          <Input
            label="Teléfono (mín. 4 dígitos)"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ej. 5678 o 5512345678"
            error={fieldErrors.phone}
          />
        </div>

        <Button type="submit" loading={loading} disabled={loading} className="w-full">
          <Search className="size-4" aria-hidden />
          <span>Buscar pedido</span>
        </Button>
      </form>

      {!online ? (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-md border border-accent-strong/50 bg-surface-2 p-3 text-xs text-fg"
        >
          <WifiOff className="size-4 shrink-0 text-accent" aria-hidden />
          <span>Sin conexión. Recupera internet para consultar tu pedido.</span>
        </div>
      ) : null}

      {lookupError ? (
        <div role="alert" className="mt-4 rounded-md border border-line bg-surface-2 p-3.5 text-sm text-muted">
          {lookupError}
        </div>
      ) : null}

      {result ? (
        <div className="mt-4 space-y-4 rounded-lg border border-line bg-bg p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">Pedido</p>
              <p className="num font-mono text-2xl font-semibold text-fg">
                #{String(result.number).padStart(4, "0")}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(result.placed_at)}</p>
            </div>
            <OrderStatusBadge status={result.status} />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {result.fulfillment_type ? (
              <Badge tone="neutral" className="gap-1.5">
                {isDelivery ? (
                  <Truck className="size-3 text-accent" aria-hidden />
                ) : (
                  <Store className="size-3 text-accent" aria-hidden />
                )}
                {isDelivery ? "A domicilio" : "Recoger en sucursal"}
              </Badge>
            ) : null}
            {typeof result.estimated_minutes === "number" ? (
              <span className="num inline-flex items-center gap-1 font-mono text-fg">
                <Clock3 className="size-3 text-accent" aria-hidden />
                {result.estimated_minutes} min est.
              </span>
            ) : null}
          </div>

          {result.items && result.items.length > 0 ? (
            <ul className="divide-y divide-line rounded-md border border-line bg-surface-2">
              {result.items.map((item, idx) => {
                const label = item.product_name ?? item.name ?? `Producto ${idx + 1}`;
                const lineTotal =
                  item.line_total_cents ??
                  (item.unit_price_cents !== undefined ? item.unit_price_cents * item.quantity : undefined);
                return (
                  <li
                    key={item.id ?? `${item.product_id}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="text-fg">
                      <span className="num mr-1.5 text-muted">{item.quantity}×</span>
                      {label}
                    </span>
                    {lineTotal !== undefined ? (
                      <span className="num text-muted">{formatMoney(lineTotal, currency)}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className="space-y-1.5 border-t border-line pt-3">
            {showDeliveryFee ? (
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Envío</span>
                <span className="num text-fg">
                  {result.delivery_fee_cents === 0
                    ? "Sin costo"
                    : formatMoney(result.delivery_fee_cents ?? 0, currency)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted">
                {STATUS_HELP[result.status] ?? "Estado actualizado desde la sucursal."}
              </span>
              <span className="num shrink-0 text-lg font-semibold text-fg">
                {formatMoney(result.total_cents, currency)}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
