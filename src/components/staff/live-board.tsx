"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { BoardCall, BoardOrder, BoardTable } from "@/lib/live-state";
import type { Stage } from "@/lib/orders";
import type { MoveOrdersInput } from "@/lib/validation/live";
import type { LiveResponse } from "@/server/actions/live";
import type { LiveSnapshot } from "@/server/live/hub";
import { useLiveBoard } from "./use-live-board";

/**
 * What the Floor and Kitchen tabs share: the live board with taps applied at once,
 * the actions, and the notice at the bottom ("T4 · #18 ready. Undo").
 */

export type BoardActions = {
  moveOrders: (input: MoveOrdersInput) => Promise<LiveResponse>;
  answerCall: (callId: string) => Promise<LiveResponse>;
  closeTable: (tableId: string) => Promise<LiveResponse>;
};
type Notice = { text: string; problem?: boolean; undo?: () => void };

const DONE_LABEL: Record<Stage | "cancelled", string> = { placed: "moved back", preparing: "sent to the kitchen", ready: "ready", served: "served", cancelled: "cancelled" };
const NOTICE_MS = 7000;
/** An order not yet ready after this long shows its age in red. */
export const LATE_MIN = 10;

export const minutesSince = (from: number, now: number) => Math.max(0, Math.floor((now - from) / 60_000));

export const age = (from: number, now: number) => {
  const min = minutesSince(from, now);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h ${min % 60} min` : `${Math.floor(h / 24)} d`;
};

export function useBoardWork(initial: LiveSnapshot, p: BoardActions) {
  const live = useLiveBoard(initial);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice]);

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

  return { board: live.board, clock: live.clock, notice, move, answer, closeTable };
}

/** Saved, undo, or what went wrong: a key bar at the bottom of the screen. */
export function NoticeBar({ notice }: { notice: Notice | null }) {
  return (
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
  );
}

export type Figure = { label: string; value: string; alert?: boolean; end?: boolean };

/** The few numbers that matter on this tab, in one ruled strip. */
export function CountStrip({ figures, label }: { figures: Figure[]; label: string }) {
  return (
    // Two by two on a phone (hairlines from the gap), one row from sm up.
    <dl aria-label={label} className="mb-6 grid grid-cols-2 gap-px border-[1.5px] border-key bg-tone-2 sm:flex sm:gap-0 sm:bg-stock">
      {figures.map((f) => (
        <div key={f.label} className={cn("flex min-w-0 flex-col-reverse border-tone-2 bg-stock px-4 pt-2.5 pb-2 sm:px-5 sm:not-last:border-r", f.end && "sm:ml-auto sm:border-l")}>
          <dt className="text-[11px] font-semibold tracking-[0.12em] text-tone-4 uppercase">{f.label}</dt>
          <dd className={cn("font-display-tight text-[1.625rem]", f.alert && "text-danger")}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

type Tone = "plain" | "hot" | "spot" | "key" | "stock";
const TONE: Record<Tone, string> = { plain: "bg-tone-1 text-key", hot: "bg-gold text-on-gold", spot: "bg-spot text-stock", key: "bg-key text-stock", stock: "bg-stock text-key" };

/** A small rounded count. Gold ("hot") means someone is waiting on you. */
export function Count({ n, tone = "plain", className }: { n: number; tone?: Tone; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] min-w-6 items-center justify-center rounded-full px-1.5 font-sans text-[13px] leading-none font-bold tracking-normal normal-case [font-stretch:100%]",
        TONE[tone],
        className,
      )}
    >
      {n}
    </span>
  );
}
