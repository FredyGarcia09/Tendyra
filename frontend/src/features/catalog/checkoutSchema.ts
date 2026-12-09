import { z } from "zod";

export const checkoutSchema = z.object({
  customer_name: z
    .string()
    .trim()
    .min(2, "Ingresa tu nombre completo (mínimo 2 caracteres)")
    .max(120, "Máximo 120 caracteres"),
  customer_phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{8,20}$/, "Ingresa un teléfono válido (8 a 20 caracteres)"),
  notes: z.string().trim().max(500, "Máximo 500 caracteres").optional().or(z.literal("")),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
