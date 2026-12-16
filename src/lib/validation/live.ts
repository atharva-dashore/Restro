import { z } from "zod";

const stage = z.enum(["placed", "preparing", "ready", "served"]);

/** `from` is what the person saw on screen; the server refuses if an order has moved since. */
export const moveOrdersSchema = z.object({ orderIds: z.array(z.uuid()).min(1).max(50), from: stage, to: z.enum([...stage.options, "cancelled"]) });
export type MoveOrdersInput = z.infer<typeof moveOrdersSchema>;
