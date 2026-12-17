import { z } from "zod";
import { MAX_LINE_QTY } from "@/lib/orders";

const MAX_ORDER_LINES = 30;

export const guestNameSchema = z.object({
  name: z.string().trim().min(1, "Enter your name so staff know whose order it is.").max(40, "Keep it under 40 characters."),
});

/** What the guest sends. Prices are never accepted from the client (ADR-006). */
export const placeOrderSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.uuid(),
        variantId: z.uuid().nullish(),
        qty: z.number().int().min(1).max(MAX_LINE_QTY),
      }),
    )
    .min(1, "Your order is empty.")
    .max(MAX_ORDER_LINES),
  note: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
});
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});
