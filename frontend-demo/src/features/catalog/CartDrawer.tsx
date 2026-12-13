import { useRef, useState, type FormEvent } from "react";
import { Minus, Plus, ShoppingBag, Store, Trash2, Truck } from "lucide-react";
import { Badge, Button, Drawer, Input, Textarea } from "@/design/components/ui";
import { cn } from "@/design/cn";
import {
  clearCart,
  placeOrder,
  setCartQuantity,
  useDemoStore,
} from "@/data/store";
import type { Business, DeliveryType, Order } from "@/data/types";
import { formatMoney } from "@/lib/money";
import { deliveryFeeFor } from "@/lib/orders";

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  business: Business;
  onOrderConfirmed: (order: Order) => void;
}

export function CartDrawer({ open, onClose, business, onOrderConfirmed }: CartDrawerProps) {
  const state = useDemoStore();
  const [deliveryType, setDeliveryType] = useState<DeliveryType>(
    business.deliveryEnabled ? "domicilio" : "recoger",
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitting = useRef(false);

  const cart = state.carts[business.slug] ?? [];
  const lines = cart.flatMap((line) => {
    const product = state.products.find((item) => item.id === line.productId);
    return product ? [{ product, quantity: line.quantity }] : [];
  });
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce(
    (sum, line) => sum + line.product.priceCents * line.quantity,
    0,
  );
  const deliveryFee = deliveryFeeFor(business, subtotal, deliveryType);
  const total = subtotal + deliveryFee;

  function resetForm() {
    setName("");
    setPhone("");
    setAddress("");
    setNotes("");
    setErrors({});
    setSubmitError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || lines.length === 0) return;
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = "Escribe el nombre de quien recibe.";
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 10) nextErrors.phone = "Escribe un teléfono de 10 dígitos.";
    if (deliveryType === "domicilio" && address.trim().length < 8) {
      nextErrors.address = "Escribe una dirección completa para la entrega.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    submitting.current = true;
    setSubmitError(null);
    const order = placeOrder({
      businessSlug: business.slug,
      items: cart,
      channel: "catalogo",
      status: "pendiente",
      deliveryType,
      customerName: name.trim(),
      customerPhone: phone.trim(),
      ...(deliveryType === "domicilio" ? { address: address.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    submitting.current = false;

    if (!order) {
      setSubmitError(
        "Una de las piezas se agotó mientras armabas el pedido. Revisa tu carrito y vuelve a intentarlo.",
      );
      return;
    }

    clearCart(business.slug);
    resetForm();
    onClose();
    onOrderConfirmed(order);
  }

  return (
    <Drawer open={open} onClose={onClose} title="Tu pedido" side="right">
      <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <ShoppingBag className="size-4 text-accent" aria-hidden />
          <span className="num">{itemCount}</span>
          <span>{itemCount === 1 ? "artículo" : "artículos"}</span>
        </div>
        {lines.length > 0 ? (
          <Button
            variant="ghost"
            size="md"
            onClick={() => clearCart(business.slug)}
            className="px-2.5 text-xs text-muted hover:text-fg"
          >
            Vaciar
          </Button>
        ) : null}
      </div>

      {lines.length === 0 ? (
        <div className="flex flex-col items-center justify-center space-y-3 py-16 text-center">
          <ShoppingBag className="size-8 text-muted" aria-hidden />
          <p className="font-display text-2xl text-fg">Tu pedido está vacío</p>
          <p className="max-w-xs text-sm text-muted">
            Explora el catálogo de {business.shortName} y agrega lo que quieras probar.
          </p>
          <Button variant="secondary" onClick={onClose}>
            Seguir explorando
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <ul className="divide-y divide-line border-b border-line">
            {lines.map(({ product, quantity }) => (
              <li key={product.id} className="flex items-start justify-between gap-3 py-3.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-sm font-medium text-fg">{product.name}</p>
                  <p className="num text-xs text-muted">
                    {formatMoney(product.priceCents)} c/u · {product.unitLabel}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => setCartQuantity(business.slug, product.id, quantity - 1)}
                    aria-label={`Disminuir ${product.name}`}
                    className="size-11 min-h-11"
                  >
                    <Minus className="size-3.5" aria-hidden />
                  </Button>
                  <span className="num min-w-8 text-center text-sm font-medium">{quantity}</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    disabled={quantity >= product.stock && product.trackStock}
                    onClick={() => setCartQuantity(business.slug, product.id, quantity + 1)}
                    aria-label={`Aumentar ${product.name}`}
                    className="size-11 min-h-11"
                  >
                    <Plus className="size-3.5" aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setCartQuantity(business.slug, product.id, 0)}
                    aria-label={`Quitar ${product.name}`}
                    className="size-11 min-h-11 text-muted hover:text-accent"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
          </ul>

          <section className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Entrega</p>
            {business.deliveryEnabled ? (
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de entrega">
                <button
                  type="button"
                  onClick={() => setDeliveryType("domicilio")}
                  aria-pressed={deliveryType === "domicilio"}
                  className={cn(
                    "flex min-h-14 items-center gap-2.5 rounded-md border px-3 text-left transition-colors",
                    deliveryType === "domicilio"
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface-2 text-fg hover:border-graphite-400",
                  )}
                >
                  <Truck className="size-4 shrink-0" aria-hidden />
                  <span className="text-xs font-medium">A domicilio</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryType("recoger")}
                  aria-pressed={deliveryType === "recoger"}
                  className={cn(
                    "flex min-h-14 items-center gap-2.5 rounded-md border px-3 text-left transition-colors",
                    deliveryType === "recoger"
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface-2 text-fg hover:border-graphite-400",
                  )}
                >
                  <Store className="size-4 shrink-0" aria-hidden />
                  <span className="text-xs font-medium">Recoger</span>
                </button>
              </div>
            ) : (
              <p className="rounded-md border border-line bg-surface-2 p-3 text-xs text-muted">
                Este negocio atiende únicamente con recolección en sucursal.
              </p>
            )}
            {deliveryType === "domicilio" && business.deliveryEnabled ? (
              <Textarea
                label="Dirección de entrega"
                rows={2}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Calle, número, colonia y referencias"
                error={errors.address}
                autoComplete="street-address"
              />
            ) : null}
          </section>

          <section className="space-y-3">
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Tus datos</p>
            <Input
              label="Nombre completo"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Valeria Mendoza"
              error={errors.name}
              autoComplete="name"
            />
            <Input
              label="Teléfono (WhatsApp)"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Ej. 55 1234 5678"
              error={errors.phone}
              autoComplete="tel"
            />
            <Textarea
              label="Notas del pedido (opcional)"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Indicaciones de preparación o entrega"
            />
          </section>

          <section className="space-y-1.5 rounded-md border border-line bg-surface-2 p-3.5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Subtotal</span>
              <span className="num text-fg">{formatMoney(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Envío</span>
              <span className="num text-fg">
                {deliveryType === "domicilio"
                  ? deliveryFee === 0
                    ? "Sin costo"
                    : formatMoney(deliveryFee)
                  : "—"}
              </span>
            </div>
            {deliveryType === "domicilio" &&
            business.freeDeliveryThresholdCents !== null &&
            subtotal < business.freeDeliveryThresholdCents ? (
              <p className="border-t border-line pt-1.5 text-[11px] leading-relaxed text-muted">
                Envío sin costo desde {formatMoney(business.freeDeliveryThresholdCents)}.
              </p>
            ) : null}
            <div className="flex items-baseline justify-between border-t border-line pt-2">
              <span className="text-sm font-medium text-fg">Total</span>
              <span className="num text-xl font-semibold text-fg">{formatMoney(total)}</span>
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-md border border-accent-strong/50 bg-surface-2 p-3 text-xs leading-relaxed text-fg">
            <Badge tone="warning" className="mt-0.5 shrink-0">
              Pendiente
            </Badge>
            <span>
              Al enviar el pedido, queda pendiente de confirmación por la sucursal. El pago se
              realiza al recibir o recoger.
            </span>
          </div>

          {submitError ? (
            <div role="alert" className="rounded-md border border-accent-strong bg-surface-2 p-3 text-xs text-fg">
              <p className="font-medium text-accent">No se pudo enviar el pedido</p>
              <p className="mt-0.5 text-muted">{submitError}</p>
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={lines.length === 0}>
            Enviar pedido a la sucursal
          </Button>
        </form>
      )}
    </Drawer>
  );
}
