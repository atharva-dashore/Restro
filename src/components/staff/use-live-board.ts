"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRealtime } from "@/components/use-realtime";
import type { Board } from "@/lib/live-state";
import type { Stage } from "@/lib/orders";
import type { LiveResponse } from "@/server/actions/live";
import type { LiveSnapshot } from "@/server/live/hub";

/**
 * Keeps the board current and applies taps at once.
 * - The server pushes a fresh board after every change (useRealtime).
 * - A tap shows immediately as an overlay, until its action has been saved and answered.
 * - Boards carry `origin` + `seq`; an older one never replaces a newer one.
 */
export function useLiveBoard(slug: string, initial: LiveSnapshot) {
  const [shownLive, setLive] = useState(initial);
  const [orderMoves, setOrderMoves] = useState<Record<string, Stage | "cancelled">>({});
  const [answered, setAnswered] = useState<Record<string, true>>({});
  const [closing, setClosing] = useState<Record<string, true>>({});
  const [clock, setClock] = useState(initial.now);
  const [failing, setFailing] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const skew = useRef(0);
  const online = useRef(false);
  const fails = useRef(0);

  const tellTime = useCallback((serverNow: number) => {
    skew.current = serverNow - Date.now();
    setClock(serverNow);
  }, []);

  /** Pushes may switch to another server's numbering; an action's answer may not while pushes are flowing. */
  const adopt = useCallback(
    (next: LiveSnapshot, pushed: boolean) => {
      tellTime(next.now);
      setLive((cur) => (cur.origin === next.origin ? (next.seq >= cur.seq ? next : cur) : pushed || !online.current ? next : cur));
    },
    [tellTime],
  );

  const { connected } = useRealtime<LiveSnapshot>({
    slug,
    event: "board",
    enabled: !signedOut,
    onData: (next) => {
      fails.current = 0;
      setFailing(false);
      adopt(next, true);
    },
    onDenied: () => setSignedOut(true),
    backup: async () => {
      try {
        const res = await fetch(`/api/staff/${slug}/live?v=${shownLive.origin}.${shownLive.seq}`, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
        if (res.status === 401 || res.status === 404) return setSignedOut(true);
        if (!res.ok) throw new Error(String(res.status));
        const feed = (await res.json()) as { now: number; live?: LiveSnapshot };
        fails.current = 0;
        setFailing(false);
        if (feed.live) adopt(feed.live, true);
        else tellTime(feed.now);
      } catch {
        if (++fails.current >= 2) setFailing(true);
      }
    },
  });
  useEffect(() => {
    online.current = connected;
  }, [connected]);

  useEffect(() => {
    skew.current = initial.now - Date.now();
    const tick = setInterval(() => setClock(Date.now() + skew.current), 15_000);
    return () => clearInterval(tick);
  }, [initial.now]);

  /** Runs a change and adopts the board it returns. Never throws. */
  const settle = useCallback(
    async (work: Promise<LiveResponse>): Promise<LiveResponse> => {
      const r = await work.catch((): LiveResponse => ({ ok: false, message: "That didn’t save. Check the connection and try again." }));
      if (r.live) adopt(r.live, false);
      return r;
    },
    [adopt],
  );

  const withOverlay = useCallback(
    async <T,>(set: React.Dispatch<React.SetStateAction<Record<string, T>>>, ids: string[], to: T, work: Promise<LiveResponse>) => {
      set((m) => ({ ...m, ...Object.fromEntries(ids.map((id) => [id, to])) }));
      const r = await settle(work);
      set((m) => {
        const rest = { ...m };
        for (const id of ids) delete rest[id];
        return rest;
      });
      return r;
    },
    [settle],
  );

  const { board } = shownLive;
  const shown = useMemo<Board>(
    () => ({
      orders: board.orders.flatMap((o) => {
        const status = orderMoves[o.id] ?? o.status;
        return status === "cancelled" || closing[o.tableId] ? [] : [{ ...o, status }];
      }),
      calls: board.calls.filter((c) => !answered[c.id] && !closing[c.tableId]),
      tables: board.tables.map((t) => (closing[t.id] ? { ...t, since: null, guests: [], totalPaise: 0 } : t)),
    }),
    [board, orderMoves, answered, closing],
  );

  return {
    board: shown,
    clock,
    failing,
    signedOut,
    moveOrders: (ids: string[], to: Stage | "cancelled", work: Promise<LiveResponse>) => withOverlay(setOrderMoves, ids, to, work),
    answerCall: (id: string, work: Promise<LiveResponse>) => withOverlay(setAnswered, [id], true as const, work),
    closeTable: (id: string, work: Promise<LiveResponse>) => withOverlay(setClosing, [id], true as const, work),
  };
}
