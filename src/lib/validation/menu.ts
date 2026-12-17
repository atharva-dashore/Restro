import { z } from "zod";
import { MAX_PRICE_PAISE, parseRupees } from "@/lib/money";

export const DIETS = ["veg", "non_veg", "egg", "vegan"] as const;
export const MAX_VARIANTS = 6;
/** Far above any real menu. Stops one account from filling the database or slowing guest pages. */
export const MAX_CATEGORIES = 60;
export const MAX_ITEMS = 1000;

const rupees = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const p = parseRupees(v);
    if (p === null) {
      ctx.addIssue({ code: "custom", message: v ? "Enter a price like 160 or 99.50 (up to ₹1,00,000)." : "Enter a price." });
      return z.NEVER;
    }
    return p;
  });

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Enter a category name.").max(40, "Keep it under 40 characters."),
});

export const variantSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Name this size, e.g. Large.").max(24, "Keep it under 24 characters."),
  priceMinor: rupees,
});

/**
 * One menu item. Either a single price, or 2–6 sizes (Large/Small, Half/Full);
 * with sizes, the item's own price becomes the lowest size price ("from").
 */
export const itemSchema = z
  .object({
    categoryId: z.uuid("Pick a category."),
    name: z.string().trim().min(1, "Enter the item name.").max(80, "Keep it under 80 characters."),
    description: z
      .string()
      .trim()
      .max(240, "Keep it under 240 characters.")
      .transform((v) => (v === "" ? null : v)),
    diet: z.enum(DIETS, "Choose veg, non-veg, egg or vegan."),
    isAvailable: z.boolean(),
    hasVariants: z.boolean(),
    price: z.string(),
    variants: z.array(variantSchema).max(MAX_VARIANTS, `Up to ${MAX_VARIANTS} sizes.`),
  })
  .superRefine((v, ctx) => {
    if (v.hasVariants) {
      if (v.variants.length < 2) ctx.addIssue({ code: "custom", path: ["variants"], message: "Add at least two sizes, or turn sizes off." });
      const names = v.variants.map((x) => x.name.toLowerCase());
      if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", path: ["variants"], message: "Each size needs a different name." });
    } else if (parseRupees(v.price) === null) {
      ctx.addIssue({ code: "custom", path: ["price"], message: "Enter a price like 160 or 99.50 (up to ₹1,00,000)." });
    }
  })
  .transform(({ hasVariants, price, variants, ...rest }) => {
    const vs = hasVariants ? variants : [];
    const priceMinor = hasVariants ? Math.min(...vs.map((x) => x.priceMinor)) : (parseRupees(price) as number);
    return { ...rest, priceMinor: Math.min(priceMinor, MAX_PRICE_PAISE), variants: vs };
  });

export type ItemInput = z.output<typeof itemSchema>;
