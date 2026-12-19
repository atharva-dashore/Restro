"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { BoardOrder } from "@/lib/live-state";
import type { Stage } from "@/lib/orders";
import type { LiveSnapshot } from "@/server/live/hub";
import { age, Count, CountStrip, LATE_MIN, minutesSince, NoticeBar, useBoardWork, type BoardActions } from "./live-board";
import { TicketLines } from "./ticket-lines";

type Lane = {
  title: string;
  short: string;
  stage: Exclude<Stage, "served">;
  next: Stage;
  action: string;
  button: "spot" | "ink" | "outline";
  head: string;
  count: "stock" | "spot";
  empty: string;
};
/** New in the spot ink, cooking in key ink, ready outlined in spot: three inks, one order of service. */
export const LANES: Lane[] = [
  { title: "New", short: "New", stage: "placed", next: "preparing", action: "Accept", button: "spot", head: "bg-spot text-stock", count: "stock", empty: "New orders appear here by themselves." },
  { title: "In the kitchen", short: "Cooking", stage: "preparing", next: "ready", action: "Mark ready", button: "ink", head: "bg-key text-stock", count: "stock", empty: "Nothing being prepared." },
  { title: "Ready", short: "Ready", stage: "ready", next: "served", action: "Mark served", button: "outline", head: "bg-stock text-spot shadow-[inset_0_0_0_2px_var(--spot)]", count: "spot", empty: "Nothing waiting to be served." },
];

/** What to cook and what to carry: one lane per step, tickets oldest first. */
export function KitchenBoard({ initial, actions }: { initial: LiveSnapshot; actions: BoardActions }) {
  const { board, clock, notice, move } = useBoardWork(initial, actions);
  const [shown, setShown] = useState<Lane["stage"]>("placed");
  const byStage = (s: Lane["stage"]) => board.orders.filter((o) => o.status === s);
  const waiting = board.orders.filter((o) => o.status === "placed" || o.status === "preparing");
  const oldest = waiting.length ? Math.min(...waiting.map((o) => o.placedAt)) : null;

  return (
    <>
      <h1 className="sr-only">Kitchen</h1>
      <CountStrip
        label="Kitchen at a glance"
        figures={[
          { label: "New", value: String(byStage("placed").length) },
          { label: "Cooking", value: String(byStage("preparing").length) },
          { label: "Ready to serve", value: String(byStage("ready").length) },
          { label: "Oldest order", value: oldest === null ? "–" : age(oldest, clock), alert: oldest !== null && minutesSince(oldest, clock) >= LATE_MIN, end: true },
        ]}
      />

      {/* On a phone the lanes are one at a time; from md up, side by side. */}
      <div role="group" aria-label="Show lane" className="mb-4 grid grid-cols-3 border-[1.5px] border-key md:hidden">
        {LANES.map((l) => {
          const on = shown === l.stage;
          return (
            <button
              key={l.stage}
              type="button"
              aria-pressed={on}
              onClick={() => setShown(l.stage)}
              className={cn("flex h-11 items-center justify-center gap-1.5 font-bold not-last:border-r not-last:border-tone-2", on ? "bg-key text-stock" : "bg-stock text-key")}
            >
              {l.short} <Count n={byStage(l.stage).length} tone={on ? "stock" : "plain"} />
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-4 pb-20 md:grid-cols-3">
        {LANES.map((l) => {
          const list = byStage(l.stage);
          return (
            <section key={l.stage} aria-label={`${l.title}: ${list.length}`} className={cn("min-w-0 md:block md:min-h-[28rem] md:bg-tone-1", shown === l.stage ? "block" : "hidden")}>
              <h2 className={cn("font-display-tight flex items-center justify-between px-3 pt-2.5 pb-2 text-[1.5rem] max-md:hidden", l.head)}>
                {l.title}
                <Count n={list.length} tone={l.count} className="h-[26px] min-w-[30px] text-sm" />
              </h2>
              {list.length ? (
                <ul className="grid gap-2.5 md:p-2.5">
                  {list.map((o) => (
                    <Ticket key={o.id} order={o} lane={l} now={clock} onMove={(to) => void move(o, to)} />
                  ))}
                </ul>
              ) : (
                <p className="px-1 py-4 text-tone-4 md:px-3.5">{l.empty}</p>
              )}
            </section>
          );
        })}
      </div>
      <NoticeBar notice={notice} />
    </>
  );
}

function Ticket({ order: o, lane, now, onMove }: { order: BoardOrder; lane: Lane; now: number; onMove: (to: Stage | "cancelled") => void }) {
  const [asking, setAsking] = useState(false);
  const isNew = o.status === "placed";
  const late = o.status !== "ready" && minutesSince(o.placedAt, now) >= LATE_MIN;
  return (
    <li className="border-[1.5px] border-key bg-stock">
      <div className={cn("flex items-end justify-between gap-3 px-3.5 pt-3 pb-2", isNew ? "border-b-2 border-gold bg-gold-wash" : "border-b border-tone-2")}>
        <span className="font-display-tight min-w-0 truncate text-[1.75rem]">{o.table}</span>
        <span className={cn("shrink-0 text-sm font-semibold", late && "text-danger")}>
          #{o.number} · {age(o.placedAt, now)}
          {late ? <span className="sr-only"> (late)</span> : null}
        </span>
      </div>
      <div className="px-3.5 py-3">
        <p className="mb-2 truncate text-sm text-tone-4">{o.guest}</p>
        <TicketLines lines={o.lines} />
        {o.note ? <p className="mt-3 bg-tone-1 px-3 py-2 font-semibold break-words">{o.note}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-tone-2 px-3.5 py-3">
        {asking ? (
          <>
            <span className="w-full text-sm font-semibold text-danger">Cancel #{o.number}? The guest will see it was cancelled.</span>
            <Button variant="danger" onClick={() => onMove("cancelled")} autoFocus>
              Cancel order
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              Keep
            </Button>
          </>
        ) : (
          <>
            <Button variant={lane.button} className="flex-1" onClick={() => onMove(lane.next)} aria-label={`${lane.action}, order ${o.number}`}>
              {lane.action}
            </Button>
            <Button variant="ghost" className="px-4" onClick={() => setAsking(true)} aria-label={`Cancel order ${o.number}`}>
              Cancel
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
