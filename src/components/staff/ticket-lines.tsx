import type { TicketLine } from "@/lib/live-state";

/** "2 × Masala Dosa (Large)" lines, as the kitchen reads them. */
export function TicketLines({ lines }: { lines: TicketLine[] }) {
  return (
    <ul className="grid gap-1">
      {lines.map((l, i) => (
        <li key={i} className="grid grid-cols-[2rem_minmax(0,1fr)] text-[17px] leading-snug">
          <span className="font-bold">{l.qty}×</span>
          <span className="font-semibold break-words">
            {l.name}
            {l.variant ? <span className="font-normal"> ({l.variant})</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
