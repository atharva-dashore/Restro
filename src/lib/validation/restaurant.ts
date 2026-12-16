import { z } from "zod";
import { slugProblem } from "@/lib/slug";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .transform((v) => (v === "" ? null : v));

/** Editable restaurant profile. Shared by the form (client hints) and actions (authority). */
export const restaurantProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter the restaurant's name.").max(60, "Keep the name under 60 characters."),
  locality: optionalText(80),
  address: optionalText(300),
  phone: optionalText(20).refine((v) => v === null || /^\+?[0-9][0-9 ()-]{6,19}$/.test(v), "Enter a phone number, e.g. +91 99267 01777."),
  accentColor: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v.toUpperCase()))
    .refine((v) => v === null || /^#[0-9A-F]{6}$/.test(v), "Pick a colour."),
});

export const createRestaurantSchema = restaurantProfileSchema.extend({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((v, ctx) => {
      const problem = slugProblem(v);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
});

export type RestaurantProfileInput = z.input<typeof restaurantProfileSchema>;

/** Field → first message, for inline form errors. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

export type FormState = { ok?: boolean; message?: string; errors?: Record<string, string>; values?: Record<string, string> };
