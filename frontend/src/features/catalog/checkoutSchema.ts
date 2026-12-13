import { z } from "zod";

export const checkoutSchema = z
  .object({
    fulfillment_type: z.enum(["pickup", "delivery"]),
    delivery_address: z.string().trim().max(300, "Máximo 300 caracteres").optional().or(z.literal("")),
    payment_method: z.enum(["", "cash", "card", "transfer"]).optional(),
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
  })
  .superRefine((data, ctx) => {
    if (data.fulfillment_type === "delivery") {
      const address = (data.delivery_address ?? "").trim();
      if (address.length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["delivery_address"],
          message: "Ingresa una dirección completa para la entrega (mínimo 5 caracteres)",
        });
      }
    }
  });

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;
