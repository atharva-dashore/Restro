import { formatPaise } from "@/lib/money";
import type { GuestOrder } from "@/server/services/guest";

/** What was ordered and what it costs: one order, or the whole visit. */
export function OrderLines({ lines, totalPaise }: { lines: GuestOrder["lines"]; totalPaise: number }) {
  return (
    <ul className="mt-2 border-t-2 border-key">
      {lines.map((l, i) => (
        <li key={i} className="flex items-baseline justify-between gap-3 border-b border-tone-2 py-2.5">
          <span className="min-w-0 break-words">
            <span className="font-semibold">
              {l.qty} × {l.name}
            </span>
            {l.variant ? <span className="text-tone-4"> · {l.variant}</span> : null}
          </span>
          <span>{formatPaise(l.qty * l.unitPaise)}</span>
        </li>
      ))}
      <li className="flex items-baseline justify-between pt-2.5">
        <span className="font-display-tight text-lg">Total</span>
        <span className="font-display-tight text-lg">{formatPaise(totalPaise)}</span>
      </li>
    </ul>
  );
}
