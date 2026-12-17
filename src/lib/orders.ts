import type { OrderStatus } from "@/components/ui/status-track";

/**
 * Order lifecycle rules, shared by the server check and the dashboard buttons. Pure.
 *
 * Three taps: new → in the kitchen → ready → served (ADR-021). Closing the table serves
 * the rest. The database enum still has `accepted`; it counts as "in the kitchen".
 */
export type Stage = "placed" | "preparing" | "ready" | "served";

/** Most of one dish in one order: the stepper stops here and the server refuses more. */
export const MAX_LINE_QTY = 20;

const FLOW: readonly Stage[] = ["placed", "preparing", "ready", "served"];

/** Accepted but not served yet. */
export const KITCHEN_STATUSES = ["accepted", "preparing", "ready"] as const satisfies readonly OrderStatus[];
export const LIVE_STATUSES = ["placed", ...KITCHEN_STATUSES] as const satisfies readonly OrderStatus[];

const inKitchen = (s: OrderStatus) => (KITCHEN_STATUSES as readonly OrderStatus[]).includes(s);

export const isLive = (s: OrderStatus) => s === "placed" || inKitchen(s);

export const stageOf = (s: Exclude<OrderStatus, "cancelled">): Stage => (s === "accepted" ? "preparing" : s);

/** The database statuses that make up a stage. */
export const statusesIn = (s: Stage): OrderStatus[] => (s === "preparing" ? ["accepted", "preparing"] : [s]);

/** One step forward, one step back (undo a mis-tap), or cancel while live. Cancelled is final: the guest was told. */
export function canMove(from: Stage, to: Stage | "cancelled"): boolean {
  if (to === "cancelled") return from !== "served";
  return Math.abs(FLOW.indexOf(from) - FLOW.indexOf(to)) === 1;
}
