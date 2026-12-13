import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Minus, Plus, ShoppingBag, Store, Trash2, Truck, WifiOff, X } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { cn } from "@/design/cn";
import { Button, Drawer, Input, Select, Textarea } from "@/design/components/ui";
import { ApiError, NetworkError, api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useOnlineStatus } from "@/pwa/useOnlineStatus";
import {
  getCartCount,
  getEstimatedSubtotalCents,
  selectCartItems,
  useCartStore,
} from "./cartStore";
import { checkoutSchema, type CheckoutFormValues } from "./checkoutSchema";
import type { FulfillmentType, PaymentMethod, PlacePublicOrderInput, PublicOrder, PublicStore } from "./types";

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  store: PublicStore;
  onOrderConfirmed: (order: PublicOrder) => void;
}

export function CartDrawer({ open, onClose, store, onOrderConfirmed }: CartDrawerProps) {
  const online = useOnlineStatus();
  const carts = useCartStore((s) => s.carts);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);
  const ensureIdempotencyKey = useCartStore((s) => s.ensureIdempotencyKey);

  const slug = store.slug;
  const currency = store.currency;
  const settings = store.settings;
  const isStoreOpen = store.is_open !== false;
  const deliveryEnabled = settings?.delivery_enabled === true;
  const pickupEnabled = settings?.pickup_enabled !== false;
  const anyFulfillmentEnabled = deliveryEnabled || pickupEnabled;

  const defaultFulfillment: FulfillmentType = pickupEnabled ? "pickup" : "delivery";

  const items = selectCartItems(carts, slug);
  const itemCount = getCartCount(items);
  const estimatedSubtotal = getEstimatedSubtotalCents(items);

  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fulfillment_type: defaultFulfillment,
      delivery_address: "",
      payment_method: "",
      customer_name: "",
      customer_phone: "",
      notes: "",
    },
  });

  const fulfillmentType = useWatch({ control, name: "fulfillment_type" });

  useEffect(() => {
    if (fulfillmentType === "delivery" && !deliveryEnabled && pickupEnabled) {
      setValue("fulfillment_type", "pickup");
    } else if (fulfillmentType === "pickup" && !pickupEnabled && deliveryEnabled) {
      setValue("fulfillment_type", "delivery");
    }
  }, [fulfillmentType, deliveryEnabled, pickupEnabled, setValue]);

  const baseDeliveryFee = settings?.delivery_fee_cents ?? 0;
  const freeThreshold = settings?.free_delivery_threshold_cents;
  const previewDeliveryFeeCents =
    fulfillmentType === "delivery"
      ? freeThreshold !== undefined && freeThreshold > 0 && estimatedSubtotal >= freeThreshold
        ? 0
        : baseDeliveryFee
      : 0;
  const estimatedTotal = estimatedSubtotal + previewDeliveryFeeCents;

  async function onSubmit(values: CheckoutFormValues) {
    if (items.length === 0) return;

    if (!isStoreOpen) {
      setSubmitError("Esta sucursal se encuentra cerrada en este momento.");
      return;
    }

    if (!anyFulfillmentEnabled) {
      setSubmitError("Esta sucursal no acepta pedidos en línea en este momento.");
      return;
    }

    if (!online) {
      setSubmitError("Necesitas conexión a internet para enviar tu pedido.");
      return;
    }

    setSubmitError(null);

    const idempotencyKey = ensureIdempotencyKey(slug);
    const paymentMethod = values.payment_method ? (values.payment_method as PaymentMethod) : undefined;

    const body: PlacePublicOrderInput = {
      items: items.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
      })),
      channel: "web",
      fulfillment_type: values.fulfillment_type,
      ...(values.fulfillment_type === "delivery" && values.delivery_address?.trim()
        ? { delivery_address: values.delivery_address.trim() }
        : {}),
      ...(paymentMethod ? { payment_method: paymentMethod } : {}),
      customer_name: values.customer_name.trim(),
      customer_phone: values.customer_phone.trim(),
      ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
    };

    try {
      const order = await api.post<PublicOrder>(`/public/stores/${encodeURIComponent(slug)}/orders`, body, {
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
      });
      clearCart(slug);
      reset({
        fulfillment_type: defaultFulfillment,
        delivery_address: "",
        payment_method: "",
        customer_name: "",
        customer_phone: "",
        notes: "",
      });
      onClose();
      onOrderConfirmed(order);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setSubmitError("Demasiados intentos en poco tiempo. Espera unos segundos e intenta de nuevo.");
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setSubmitError(
          err.problem.detail ??
            "No pudimos completar el pedido (tienda cerrada o existencia insuficiente).",
        );
        return;
      }
      if (err instanceof NetworkError || !navigator.onLine) {
        setSubmitError("Sin conexión. Revisa tu red e intenta enviar nuevamente.");
        return;
      }
      if (err instanceof ApiError) {
        setSubmitError(err.problem.detail ?? err.problem.title ?? "No pudimos registrar tu pedido.");
        return;
      }
      setSubmitError("Ocurrió un error inesperado al enviar tu pedido.");
    }
  }

  return (
    <Drawer open={open} onClose={onClose} title="Tu pedido" side="right">
      <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <ShoppingBag className="size-4 text-accent" aria-hidden />
          <span className="num">{itemCount}</span>
          <span>{itemCount === 1 ? "artículo" : "artículos"}</span>
        </div>
        <div className="flex items-center gap-1">
          {items.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => clearCart(slug)}
              className="px-2.5 text-xs text-muted hover:text-fg"
            >
              Vaciar
            </Button>
          ) : null}
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar carrito">
            <X className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center space-y-3 py-14 text-center">
          <ShoppingBag className="size-8 text-muted" aria-hidden />
          <p className="font-display text-2xl text-fg">Tu carrito está vacío</p>
          <p className="max-w-xs text-sm text-muted">
            Agrega productos del catálogo para preparar tu orden en línea.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {!isStoreOpen ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-accent-strong bg-surface-2 p-3 text-xs text-fg"
            >
              <Lock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              <div>
                <p className="font-medium text-accent">Sucursal cerrada por el momento</p>
                <p className="mt-0.5 text-muted">
                  Tu carrito se conserva guardado, pero no es posible confirmar pedidos mientras la tienda esté cerrada.
                </p>
              </div>
            </div>
          ) : null}

          {/* Lista de artículos */}
          <ul className="divide-y divide-line border-b border-line">
            {items.map(({ product, quantity }) => {
              const tracksStock =
                product.track_stock === true ||
                (product.track_stock !== false && typeof product.stock_qty === "number");
              const maxQty = tracksStock && typeof product.stock_qty === "number" ? product.stock_qty : 99;
              return (
                <li key={product.id} className="flex items-start justify-between gap-3 py-3.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium text-fg">{product.name}</p>
                    <p className="num text-xs text-muted">
                      {formatMoney(product.price_cents, currency)} c/u
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      onClick={() => setQuantity(slug, product.id, quantity - 1)}
                      aria-label={`Disminuir ${product.name}`}
                    >
                      <Minus className="size-3.5" aria-hidden />
                    </Button>
                    <span className="num min-w-8 text-center text-sm font-medium">{quantity}</span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      disabled={quantity >= maxQty}
                      onClick={() => setQuantity(slug, product.id, quantity + 1)}
                      aria-label={`Aumentar ${product.name}`}
                    >
                      <Plus className="size-3.5" aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeItem(slug, product.id)}
                      aria-label={`Quitar ${product.name}`}
                      className="text-muted hover:text-accent"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Formulario de checkout */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <input type="hidden" {...register("fulfillment_type")} />

            <section className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Entrega</p>
              {deliveryEnabled && pickupEnabled ? (
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de entrega">
                  <button
                    type="button"
                    onClick={() => setValue("fulfillment_type", "pickup", { shouldValidate: true })}
                    aria-pressed={fulfillmentType === "pickup"}
                    className={cn(
                      "flex min-h-12 items-center gap-2.5 rounded-md border px-3 text-left transition-colors",
                      fulfillmentType === "pickup"
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line bg-surface-2 text-fg hover:border-muted",
                    )}
                  >
                    <Store className="size-4 shrink-0" aria-hidden />
                    <span className="text-xs font-medium">Recoger en sucursal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setValue("fulfillment_type", "delivery", { shouldValidate: true })}
                    aria-pressed={fulfillmentType === "delivery"}
                    className={cn(
                      "flex min-h-12 items-center gap-2.5 rounded-md border px-3 text-left transition-colors",
                      fulfillmentType === "delivery"
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line bg-surface-2 text-fg hover:border-muted",
                    )}
                  >
                    <Truck className="size-4 shrink-0" aria-hidden />
                    <span className="text-xs font-medium">A domicilio</span>
                  </button>
                </div>
              ) : deliveryEnabled ? (
                <p className="rounded-md border border-line bg-surface-2 p-3 text-xs text-fg">
                  Entrega a domicilio disponible.
                </p>
              ) : pickupEnabled ? (
                <p className="rounded-md border border-line bg-surface-2 p-3 text-xs text-muted">
                  Este negocio atiende únicamente con recolección en sucursal.
                </p>
              ) : (
                <p className="rounded-md border border-accent-strong bg-surface-2 p-3 text-xs text-accent">
                  Los pedidos en línea están deshabilitados temporalmente.
                </p>
              )}

              {fulfillmentType === "delivery" && deliveryEnabled ? (
                <Textarea
                  label="Dirección de entrega"
                  rows={2}
                  placeholder="Calle, número, colonia y referencias"
                  autoComplete="street-address"
                  error={errors.delivery_address?.message}
                  {...register("delivery_address")}
                />
              ) : null}
            </section>

            <Input
              label="Nombre completo"
              placeholder="Ej. Valeria Mendoza"
              autoComplete="name"
              error={errors.customer_name?.message}
              {...register("customer_name")}
            />
            <Input
              label="Teléfono (WhatsApp)"
              type="tel"
              placeholder="Ej. 55 1234 5678"
              autoComplete="tel"
              error={errors.customer_phone?.message}
              {...register("customer_phone")}
            />
            <Select label="Método de pago (opcional)" {...register("payment_method")}>
              <option value="">Por definir al recibir o recoger</option>
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </Select>
            <Textarea
              label="Notas del pedido (opcional)"
              rows={2}
              placeholder="Indicaciones de entrega o preparación"
              error={errors.notes?.message}
              {...register("notes")}
            />

            {/* Resumen de referencia */}
            <div className="space-y-1.5 rounded-md border border-line bg-surface-2 p-3.5">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Subtotal estimado</span>
                <span className="num text-fg">{formatMoney(estimatedSubtotal, currency)}</span>
              </div>
              {fulfillmentType === "delivery" ? (
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Envío estimado</span>
                  <span className="num text-fg">
                    {previewDeliveryFeeCents === 0
                      ? "Sin costo"
                      : formatMoney(previewDeliveryFeeCents, currency)}
                  </span>
                </div>
              ) : null}
              {fulfillmentType === "delivery" &&
              freeThreshold !== undefined &&
              freeThreshold > 0 &&
              estimatedSubtotal < freeThreshold ? (
                <p className="text-[11px] text-muted">
                  Envío sin costo desde {formatMoney(freeThreshold, currency)}.
                </p>
              ) : null}
              <div className="flex items-center justify-between border-t border-line pt-2">
                <span className="text-sm text-muted">Total estimado</span>
                <span className="num text-lg font-semibold text-fg">
                  {formatMoney(estimatedTotal, currency)}
                </span>
              </div>
              <p className="text-[11px] text-muted">
                El envío y total definitivos los calcula el servidor al confirmar tu orden.
              </p>
            </div>

            {!online ? (
              <div
                role="status"
                className="flex items-center gap-2.5 rounded-md border border-accent-strong/60 bg-surface-2 p-3 text-xs text-fg"
              >
                <WifiOff className="size-4 shrink-0 text-accent" aria-hidden />
                <span>Sin conexión. Recupera internet para confirmar tu pedido.</span>
              </div>
            ) : null}

            {submitError ? (
              <div role="alert" className="rounded-md border border-accent-strong bg-surface-2 p-3 text-xs text-fg">
                <p className="font-medium text-accent">No se pudo enviar el pedido</p>
                <p className="mt-0.5 text-muted">{submitError}</p>
              </div>
            ) : null}

            <Button
              type="submit"
              size="lg"
              loading={isSubmitting}
              disabled={!online || !isStoreOpen || !anyFulfillmentEnabled || isSubmitting}
              className="w-full"
            >
              {isStoreOpen ? "Confirmar pedido" : "Sucursal cerrada"}
            </Button>
          </form>
        </div>
      )}
    </Drawer>
  );
}
