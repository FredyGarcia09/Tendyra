import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, Input, toast } from "@/design/components/ui";
import { ApiError, api } from "@/lib/api";
import { pullProducts } from "@/lib/sync";
import { stockAdjustmentSchema, type StockAdjustmentFormValues } from "./schemas";
import { STOCK_REASON_LABELS, type Product, type StockAdjustmentReason } from "./types";

export interface StockAdjustmentDialogProps {
  product: Product | null;
  onClose: () => void;
}

const REASONS: StockAdjustmentReason[] = ["purchase", "adjustment", "return"];

export function StockAdjustmentDialog({ product, onClose }: StockAdjustmentDialogProps) {
  const queryClient = useQueryClient();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StockAdjustmentFormValues>({
    resolver: zodResolver(stockAdjustmentSchema),
    defaultValues: { reason: "purchase", qty_delta: "1", note: "" },
  });

  useEffect(() => {
    if (product) {
      reset({ reason: "purchase", qty_delta: "1", note: "" });
    }
  }, [product, reset]);

  const rawDelta = useWatch({ control, name: "qty_delta" }) ?? "";
  const parsedDelta = /^-?\d+$/.test(rawDelta.trim()) ? Number(rawDelta.trim()) : null;
  const projectedStock = product && parsedDelta !== null ? product.stock_qty + parsedDelta : null;

  const mutation = useMutation({
    mutationFn: (values: StockAdjustmentFormValues) => {
      if (!product) throw new Error("Producto requerido");
      return api.post(`/products/${product.id}/stock-adjustments`, {
        qty_delta: Number(values.qty_delta.trim()),
        reason: values.reason,
        ...(values.note.trim() ? { note: values.note.trim() } : {}),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      void pullProducts().catch(() => undefined);
      toast.success("Existencia actualizada");
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          toast.error("El stock resultante no puede quedar negativo");
          return;
        }
        toast.error(err.problem.detail ?? err.problem.title);
      } else {
        toast.error("No se pudo ajustar el inventario");
      }
    },
  });

  return (
    <Dialog
      open={Boolean(product)}
      onClose={onClose}
      title={product ? `Ajustar stock · ${product.name}` : "Ajustar stock"}
      description={
        product
          ? `SKU ${product.sku} · Existencia actual: ${product.stock_qty}`
          : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="stock-adjustment-form"
            loading={mutation.isPending}
          >
            Aplicar ajuste
          </Button>
        </>
      }
    >
      <form
        id="stock-adjustment-form"
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        className="space-y-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="stock-reason" className="text-sm text-muted">
            Motivo del movimiento
          </label>
          <select
            id="stock-reason"
            className="min-h-11 rounded-md border border-line bg-surface px-3 text-fg focus:border-accent"
            {...register("reason")}
          >
            {REASONS.map((r) => (
              <option key={r} value={r}>
                {STOCK_REASON_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        <Input
          label="Variación de unidades (positivo suma, negativo resta)"
          type="number"
          step="1"
          placeholder="10 o -2"
          error={errors.qty_delta?.message}
          {...register("qty_delta")}
        />

        {projectedStock !== null ? (
          <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-muted">
            Stock resultante:{" "}
            <span className={`num font-semibold ${projectedStock < 0 ? "text-accent" : "text-fg"}`}>
              {projectedStock}
            </span>
          </p>
        ) : null}

        <Input
          label="Nota (opcional)"
          placeholder="Factura proveedor #42, merma…"
          error={errors.note?.message}
          {...register("note")}
        />
      </form>
    </Dialog>
  );
}
