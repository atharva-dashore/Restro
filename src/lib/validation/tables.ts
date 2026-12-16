import { z } from "zod";

export const MAX_TABLES = 200;

const label = z.string().trim().min(1, "Enter a table name, e.g. T4 or Patio 2.").max(20, "Keep it under 20 characters.");

export const addTablesSchema = z.object({
  prefix: z.string().trim().max(10, "Keep the prefix under 10 characters.").default("T"),
  count: z.coerce.number().int("Whole numbers only.").min(1, "Add at least one table.").max(50, "Add up to 50 at a time."),
});

export const tableSchema = z.object({
  label,
  seats: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 50) {
        ctx.addIssue({ code: "custom", message: "Seats: a number from 1 to 50, or leave empty." });
        return z.NEVER;
      }
      return n;
    }),
});
