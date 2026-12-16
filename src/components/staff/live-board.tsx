"use client";

import { useEffect, useRef, useState } from "react";
import { BellRing, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatPaise } from "@/lib/money";
import type { BoardCall, BoardOrder, BoardTable } from "@/lib/live-state";
import type { Stage } from "@/lib/orders";
import type { MoveOrdersInput } from "@/lib/validation/live";
import type { LiveResponse } from "@/server/actions/live";
import type { LiveSnapshot } from "@/server/live/hub";
import { TicketLines } from "./ticket-lines";
import { useAlerts } from "./use-alerts";
import { useLiveBoard } from "./use-live-board";

type Step = { title: string; stage: Exclude<Stage, "served">; next: Stage; action: string; empty: string };
const COLUMNS: Step[] = [
  { title: "New", stage: "placed", next: "preparing", action: "Accept", empty: "New orders appear here by themselves." },
  { title: "In the kitchen", stage: "preparing", next: "ready", action: "Mark ready", empty: "Nothing being prepared." },
  { title: "Ready", stage: "ready", next: "served", action: "Mark served", empty: "Nothing waiting to be served." },
];
const DONE_LABEL: Record<Stage | "cancelled", string> = { placed: "moved back", preparing: "sent to the kitchen", ready: "ready", served: "served", cancelled: "cancelled" };
const CALL_LABEL: Record<string, string> = { waiter: "Waiter", water: "Water", finger_bowl: "Finger bowl", cleaning: "Cleaning", cutlery: "Cutlery", bill: "Bill", other: "Help" };
const NOTICE_MS = 7000;

type Props = {
  slug: string;
  initial: LiveSnapshot;
  moveOrders: (input: MoveOrdersInput) => Promise<LiveResponse>;
  answerCall: (callId: string) => Promise<LiveResponse>;
  closeTable: (tableId: string) => Promise<LiveResponse>;
};
type Notice = { text: string; problem?: boolean; undo?: () => void };

const age = (from: number, now: number) => {
  const min = Math.max(0, Math.floor((now - from) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h ${min % 60} min` : `${Math.floor(h / 24)} d`;
};

/** The service screen: who is calling, what to cook, what to carry, who is seated. */
export function LiveBoard(p: Props) {
  const live = useLiveBoard(p.slug, p.initial);
  const { orders, calls } = live.board;
  const tables = live.board.tables.filter((t) => t.since !== null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const waiting = [...orders.filter((o) => o.status === "placed"), ...calls].map((x) => x.id);
  const alerts = useAlerts(waiting);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

  // Count in the tab title, for a screen that's behind another window.
  const title = useRef<string | null>(null);
  useEffect(() => {
    title.current ??= document.title;
    const base = title.current;
    document.title = waiting.length ? `(${waiting.length}) ${base}` : base;
  }, [waiting.length]);

  const settled = (r: LiveResponse, done: Notice | null) => setNotice(r.ok ? done : { text: r.message ?? "That didn’t save.", problem: true });

  async function move(o: BoardOrder, to: Stage | "cancelled", undoing = false) {
    setNotice(null);
    const r = await live.moveOrders([o.id], to, p.moveOrders({ orderIds: [o.id], from: o.status, to }));
    const undo = undoing || to === "cancelled" ? undefined : () => void move({ ...o, status: to }, o.status, true);
    settled(r, { text: `${o.table} · #${o.number} ${undoing ? "moved back" : DONE_LABEL[to]}.`, undo });
  }
  async function answer(c: BoardCall) {
    const r = await live.answerCall(c.id, p.answerCall(c.id));
    if (!r.ok) settled(r, null);
  }
  async function closeTable(t: BoardTable) {
    setNotice(null);
    settled(await live.closeTable(t.id, p.closeTable(t.id)), { text: `${t.label} closed.` });
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display-tight text-[2.25rem]">Live orders</h1>
        <Button variant={alerts.on ? "outline" : "ink"} size="sm" className="h-10" onClick={alerts.toggle}>
          {alerts.on ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          {alerts.on ? "Sound is on" : "Turn on sound"}
        </Button>
      </header>

      {live.signedOut || live.failing ? (
        <p role="alert" className="mb-6 border-[1.5px] border-danger px-4 py-3 font-semibold text-danger">
          {live.signedOut ? (
            <>
              You no longer have access, so this board has stopped.{" "}
              <a href={`/dashboard/${p.slug}`} className="underline">
                Sign in again
              </a>
            </>
          ) : (
            "Not connected. This board may be out of date. Trying again…"
          )}
        </p>
      ) : null}

      {calls.length ? (
        <section aria-label="Table calls" className="mb-8">
          <ul className="border-2 border-key">
            {calls.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-tone-2 px-4 py-3 last:border-b-0">
                <BellRing className="size-5 shrink-0 text-spot" aria-hidden />
                <span className="font-display-tight text-[1.5rem]">{c.table}</span>
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block font-semibold">{CALL_LABEL[c.type] ?? "Help"}</span>
                  <span className="block truncate text-sm text-tone-4">
                    {c.guest ? `${c.guest} · ` : ""}
                    {age(c.at, live.clock)}
                  </span>
                </span>
                <Button variant="spot" onClick={() => answer(c)} aria-label={`On my way to ${c.table}`}>
                  On my way
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid items-start gap-x-5 gap-y-8 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col.stage);
          return (
            <section key={col.title} aria-label={`${col.title}: ${list.length}`} className="min-w-0">
              <h2 className="font-display-tight flex items-baseline justify-between border-b-2 border-key pb-2 text-[1.5rem]">
                {col.title}
                <span className={list.length ? undefined : "text-tone-4"}>{list.length}</span>
              </h2>
              {list.length ? (
                <ul className="mt-3 grid gap-3">
                  {list.map((o) => (
                    <Ticket key={o.id} order={o} step={col} now={live.clock} onMove={(to) => void move(o, to)} />
                  ))}
                </ul>
              ) : (
                <p className="pt-3 text-tone-4">{col.empty}</p>
              )}
            </section>
          );
        })}
      </div>

      <section className="mt-12 pb-20">
        <h2 className="font-display-tight border-b-2 border-key pb-2 text-[1.5rem]">Open tables</h2>
        {tables.length ? (
          <ul>
            {tables.map((t) => (
              <TableRow key={t.id} table={t} orders={orders.filter((o) => o.tableId === t.id).length} onClose={() => closeTable(t)} />
            ))}
          </ul>
        ) : (
          <p className="pt-3 text-tone-4">No guests right now. A table opens when someone scans its QR code.</p>
        )}
      </section>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-safe">
        {notice ? (
          <div
            className={cn(
              "pointer-events-auto mb-4 flex min-h-12 max-w-full items-center gap-3 border-[1.5px] py-1 pl-4 transition-[opacity,transform] duration-200 ease-out starting:translate-y-2 starting:opacity-0",
              notice.problem ? "border-danger bg-stock text-danger" : "border-key bg-key text-stock",
              notice.undo ? "pr-1" : "pr-4",
            )}
          >
            <span className="font-semibold">{notice.text}</span>
            {notice.undo ? (
              <button type="button" onClick={notice.undo} className="h-10 rounded-full px-4 font-bold underline focus-visible:outline-stock">
                Undo
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}

function Ticket({ order: o, step, now, onMove }: { order: BoardOrder; step: Step; now: number; onMove: (to: Stage | "cancelled") => void }) {
  const [asking, setAsking] = useState(false);
  const isNew = o.status === "placed";
  return (
    <li className="border-[1.5px] border-key">
      <div className={cn("flex items-end justify-between gap-3 px-3.5 pt-3 pb-2", isNew ? "bg-spot text-stock" : "border-b border-tone-2")}>
        <span className="font-display-tight min-w-0 truncate text-[1.75rem]">{o.table}</span>
        <span className="shrink-0 text-sm font-semibold">
          #{o.number} · {age(o.placedAt, now)}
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
            <Button variant={isNew ? "spot" : "ink"} className="flex-1" onClick={() => onMove(step.next)} aria-label={`${step.action}, order ${o.number}`}>
              {step.action}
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

function TableRow({ table: t, orders, onClose }: { table: BoardTable; orders: number; onClose: () => Promise<void> }) {
  const [step, setStep] = useState<"idle" | "asking" | "closing">("idle");
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-tone-2 py-3">
      <span className="font-display-tight min-w-14 text-[1.5rem]">{t.label}</span>
      <span className="min-w-0 flex-1 basis-40">
        <span className="block truncate font-semibold">{t.guests.join(", ")}</span>
        <span className="block text-sm text-tone-4">{orders ? `${orders} ${orders === 1 ? "order" : "orders"}` : "No orders yet"}</span>
      </span>
      <span className="font-display-tight text-[1.375rem]">{formatPaise(t.totalPaise)}</span>
      {step === "idle" ? (
        <Button onClick={() => setStep("asking")} aria-label={`Close ${t.label}`}>
          Close table
        </Button>
      ) : (
        <span className="flex flex-wrap items-center gap-2">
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
