"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatPaise } from "@/lib/money";
import type { BoardCall, BoardOrder, BoardTable } from "@/lib/live-state";
import type { Stage } from "@/lib/orders";
import type { LiveSnapshot } from "@/server/live/hub";
import { age, Count, CountStrip, NoticeBar, useBoardWork, type BoardActions } from "./live-board";

const CALL_LABEL: Record<string, string> = { waiter: "Waiter", water: "Water", finger_bowl: "Finger bowl", cleaning: "Cleaning", cutlery: "Cutlery", bill: "Bill", other: "Help" };

const STAGE_PILL: { stage: Stage; label: string; className: string }[] = [
  { stage: "placed", label: "new", className: "border-gold bg-gold-wash text-key" },
  { stage: "preparing", label: "cooking", className: "border-tone-3 text-tone-4" },
  { stage: "ready", label: "ready", className: "border-spot bg-spot-wash text-spot" },
  { stage: "served", label: "served", className: "border-tone-3 text-tone-4" },
];

/** Who is calling, beside who is seated: the waiters' screen. */
export function FloorBoard({ initial, actions }: { initial: LiveSnapshot; actions: BoardActions }) {
  const { board, clock, notice, answer, closeTable } = useBoardWork(initial, actions);
  const { orders, calls } = board;
  const tables = board.tables.filter((t) => t.since !== null);
  const calling = new Set(calls.map((c) => c.tableId));
  const total = tables.reduce((n, t) => n + t.totalPaise, 0);
  const guests = tables.reduce((n, t) => n + t.guests.length, 0);

  return (
    <>
      <h1 className="sr-only">Floor</h1>
      <CountStrip
        label="Floor at a glance"
        figures={[
          { label: tables.length === 1 ? "Table open" : "Tables open", value: String(tables.length) },
          { label: guests === 1 ? "Guest" : "Guests", value: String(guests) },
          { label: calls.length === 1 ? "Call waiting" : "Calls waiting", value: String(calls.length) },
          { label: "Running total", value: formatPaise(total), end: true },
        ]}
      />

      <div className="grid items-start gap-x-6 gap-y-8 pb-20 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
        <CallsRail calls={calls} now={clock} onAnswer={(c) => void answer(c)} />

        <section aria-label={`Open tables: ${tables.length}`} className="min-w-0">
          <h2 className="font-display-tight flex items-center justify-between border-b-2 border-key pb-2 text-[1.5rem]">
            Open tables
            <Count n={tables.length} tone={tables.length ? "spot" : "plain"} />
          </h2>
          {tables.length ? (
            <ul>
              {tables.map((t) => (
                <TableRow key={t.id} table={t} calling={calling.has(t.id)} orders={orders.filter((o) => o.tableId === t.id)} onClose={() => closeTable(t)} />
              ))}
            </ul>
          ) : (
            <p className="pt-3 text-tone-4">No guests right now. A table opens when someone scans its QR code.</p>
          )}
        </section>
      </div>
      <NoticeBar notice={notice} />
    </>
  );
}

/** The label's double rule round the calls, with a gold head: the first thing a waiter looks at. */
function CallsRail({ calls, now, onAnswer }: { calls: BoardCall[]; now: number; onAnswer: (c: BoardCall) => void }) {
  return (
    <section aria-label={`Table calls: ${calls.length}`} className="min-w-0 border-2 border-key p-[3px] lg:sticky lg:top-4">
      <div className="border border-key">
        <h2 className={cn("font-display-tight flex items-center justify-between px-3 pt-2.5 pb-2 text-[1.5rem]", calls.length ? "bg-gold text-on-gold" : "border-b border-tone-2")}>
          Calls
          <Count n={calls.length} tone={calls.length ? "key" : "plain"} className="h-[26px] min-w-[30px] text-sm" />
        </h2>
        {calls.length ? (
          <ul>
            {calls.map((c) => (
              <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 border-b border-tone-2 p-3 last:border-b-0">
                <span className="font-display-tight row-span-2 min-w-[3.25rem] text-[2.125rem]">{c.table}</span>
                <span className="flex items-center gap-1.5 font-bold">
                  <BellRing className="size-4 shrink-0" aria-hidden />
                  {CALL_LABEL[c.type] ?? "Help"}
                </span>
                <span className="truncate text-sm text-tone-4">
                  {c.guest ? `${c.guest} · ` : ""}
                  {age(c.at, now)}
                </span>
                <Button variant="spot" className="col-span-2 mt-1.5" onClick={() => onAnswer(c)} aria-label={`On my way to ${c.table}`}>
                  On my way
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-4 text-tone-4">No one is calling.</p>
        )}
      </div>
    </section>
  );
}

function TableRow({ table: t, calling, orders, onClose }: { table: BoardTable; calling: boolean; orders: BoardOrder[]; onClose: () => Promise<void> }) {
  const [step, setStep] = useState<"idle" | "asking" | "closing">("idle");
  const stages = STAGE_PILL.map((s) => ({ ...s, n: orders.filter((o) => o.status === s.stage).length })).filter((s) => s.n);
  return (
    <li className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-tone-2 py-3 sm:grid-cols-[4rem_minmax(0,1fr)_auto_auto]">
      <span
        className={cn("font-display-tight px-1 pt-2.5 pb-1.5 text-center text-[1.5rem] sm:text-[1.625rem]", calling ? "bg-gold text-on-gold" : "bg-spot text-stock")}
        title={calling ? `${t.label} is calling` : undefined}
      >
        {t.label}
        {calling ? <span className="sr-only"> (calling)</span> : null}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{t.guests.join(", ")}</span>
        {stages.length ? (
          <span className="mt-1 flex flex-wrap gap-1.5">
            {stages.map((s) => (
              <span key={s.stage} className={cn("rounded-full border px-2 text-xs leading-5 font-semibold", s.className)}>
                {s.n} {s.label}
              </span>
            ))}
          </span>
        ) : (
          <span className="block text-sm text-tone-4">No orders yet</span>
        )}
      </span>
      <span className="font-display-tight text-right text-[1.375rem]">{formatPaise(t.totalPaise)}</span>
      {step === "idle" ? (
        <Button className="col-span-2 col-start-2 justify-self-start sm:col-span-1 sm:col-start-auto sm:justify-self-end" onClick={() => setStep("asking")} aria-label={`Close ${t.label}`}>
          Close table
        </Button>
      ) : (
        <span className="col-span-full flex flex-wrap items-center gap-2 sm:col-start-2">
          <span className="text-sm font-semibold">Have the guests left? Their phones stop ordering.</span>
          <Button
            variant="ink"
            loading={step === "closing"}
            autoFocus
            onClick={async () => {
              setStep("closing");
              await onClose();
              setStep("idle");
            }}
          >
            Close {t.label}
          </Button>
          <Button variant="ghost" onClick={() => setStep("idle")}>
            Keep open
          </Button>
        </span>
      )}
    </li>
  );
}
