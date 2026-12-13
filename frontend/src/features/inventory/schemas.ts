import { z } from "zod";
import { parseMoneyToCents } from "@/lib/money";

export const productFormSchema = z.object({
  sku: z.string().trim().min(1, "El SKU es obligatorio").max(64, "Máximo 64 caracteres"),
  name: z.string().trim().min(1, "El nombre es obligatorio").max(160, "Máximo 160 caracteres"),
  category_id: z.string(),
  description: z.string().max(1000, "Máximo 1000 caracteres"),
  price: z
    .string()
    .trim()
    .min(1, "El precio es obligatorio")
    .refine((v) => {
      const cents = parseMoneyToCents(v);
      return cents !== null && cents >= 0;
    }, "Ingresa un precio válido (ej. 125.00)"),
  cost: z
    .string()
    .trim()
    .refine((v) => {
      if (v === "") return true;
      const cents = parseMoneyToCents(v);
      return cents !== null && cents >= 0;
    }, "Ingresa un costo válido o déjalo vacío"),
  track_stock: z.boolean(),
  low_stock_threshold: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 0, "Debe ser un entero mayor o igual a 0"),
  is_active: z.boolean(),
  unit_label: z.string().trim().max(60, "Máximo 60 caracteres").optional(),
  ingredients: z.string().max(500, "Máximo 500 caracteres").optional(),
  tags: z.string().max(300, "Máximo 300 caracteres").optional(),
  specs: z.string().max(500, "Máximo 500 caracteres").optional(),
  prep_minutes: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1),
      "Debe ser un entero mayor o igual a 1",
    )
    .optional(),
  featured: z.boolean().optional(),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(80, "Máximo 80 caracteres"),
  position: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d+$/.test(v), "Debe ser un entero positivo"),
});

export type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export const stockAdjustmentSchema = z.object({
  reason: z.enum(["purchase", "adjustment", "return"]),
  qty_delta: z
    .string()
    .trim()
    .refine((v) => /^-?\d+$/.test(v) && Number(v) !== 0, "Ingresa un entero distinto de 0"),
  note: z.string().trim().max(240, "Máximo 240 caracteres"),
});

export type StockAdjustmentFormValues = z.infer<typeof stockAdjustmentSchema>;
