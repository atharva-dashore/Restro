import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { stageOf, type Stage } from "@/lib/orders";

export type OrderStatus = "placed" | "accepted" | "preparing" | "ready" | "served" | "cancelled";

const STEPS: { status: Stage; label: string; detail: string }[] = [
  { status: "placed", label: "Order sent", detail: "The restaurant has your order." },
  { status: "preparing", label: "Being prepared", detail: "The kitchen is on it." },
  { status: "ready", label: "Ready", detail: "On its way to your table." },
  { status: "served", label: "Served", detail: "Enjoy your meal." },
];

/** Vertical order-progress track, printed as a ruled list. */
export function StatusTrack({ status, className }: { status: OrderStatus; className?: string }) {
  if (status === "cancelled") {
    return (
      <p role="status" className={cn("self-start border-[1.5px] border-danger px-3.5 py-3 font-semibold text-danger", className)}>
        This order was cancelled. Please ask a staff member if this is unexpected.
      </p>
    );
  }
  const current = STEPS.findIndex((s) => s.status === stageOf(status));
  return (
    <ol className={cn("grid", className)}>
      {STEPS.map((step, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li
            key={step.status}
            aria-current={now ? "step" : undefined}
            className="grid grid-cols-[1.75rem_1fr] gap-x-3 border-b border-tone-2 py-3 last:border-b-0"
          >
            <span
              className={cn(
                "grid size-7 place-items-center border-[1.5px] text-sm font-bold",
                done && "border-key bg-key text-stock",
                now && "border-key bg-spot text-stock",
                !done && !now && "border-tone-3 text-tone-4",
              )}
              aria-hidden
            >
              {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <span>
              <span className={cn("block font-semibold leading-tight", !done && !now && "text-tone-4")}>{step.label}</span>
              {now ? <span className="mt-0.5 block text-sm text-tone-4">{step.detail}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
