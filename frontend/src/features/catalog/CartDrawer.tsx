import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Minus, Plus, ShoppingBag, Trash2, WifiOff, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { Button, Drawer, Input } from "@/design/components/ui";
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
import type { PlacePublicOrderInput, PublicOrder } from "./types";

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  currency: string;
  onOrderConfirmed: (order: PublicOrder) => void;
}

export function CartDrawer({ open, onClose, slug, currency, onOrderConfirmed }: CartDrawerProps) {
  const online = useOnlineStatus();
  const carts = useCartStore((s) => s.carts);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clearCart = useCartStore((s) => s.clearCart);
  const ensureIdempotencyKey = useCartStore((s) => s.ensureIdempotencyKey);

  const items = selectCartItems(carts, slug);
  const itemCount = getCartCount(items);
  const estimatedSubtotal = getEstimatedSubtotalCents(items);

  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customer_name: "",
      customer_phone: "",
      notes: "",
    },
  });

  async function onSubmit(values: CheckoutFormValues) {
    if (items.length === 0) return;

    if (!online) {
      setSubmitError("Necesitas conexión a internet para enviar tu pedido.");
      return;
    }

    setSubmitError(null);

    const idempotencyKey = ensureIdempotencyKey(slug);

    const body: PlacePublicOrderInput = {
      items: items.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
      })),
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
      reset();
      onClose();
      onOrderConfirmed(order);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setSubmitError("Demasiados intentos en poco tiempo. Espera unos segundos e intenta de nuevo.");
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setSubmitError(
          err.problem.detail ?? "Algunos productos no tienen suficiente existencia para completar el pedido.",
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
        <div className="space-y-6">
          {/* Lista de artículos */}
          <ul className="divide-y divide-line border-b border-line">
            {items.map(({ product, quantity }) => (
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
            ))}
          </ul>

          {/* Resumen de referencia */}
          <div className="rounded-md border border-line bg-surface-2 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Subtotal estimado</span>
              <span className="num text-lg font-semibold text-fg">
                {formatMoney(estimatedSubtotal, currency)}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              El precio y total definitivos se calculan al confirmar tu orden en el servidor.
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

          {/* Formulario de checkout */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
            <div className="flex flex-col gap-1.5">
              <label htmlFor="checkout-notes" className="text-sm text-muted">
                Notas del pedido (opcional)
              </label>
              <textarea
                id="checkout-notes"
                rows={3}
                placeholder="Indicaciones de entrega o preparación"
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted/60 transition-colors focus:border-accent"
                {...register("notes")}
              />
              {errors.notes?.message ? <p className="text-xs text-accent">{errors.notes.message}</p> : null}
            </div>

            <Button
              type="submit"
              size="lg"
              loading={isSubmitting}
              disabled={!online || isSubmitting}
              className="w-full"
            >
              Confirmar pedido
            </Button>
          </form>
        </div>
      )}
    </Drawer>
  );
}
