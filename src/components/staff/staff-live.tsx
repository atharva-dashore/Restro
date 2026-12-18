"use client";

import { createContext, use, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtime } from "@/components/use-realtime";
import { newest } from "@/lib/snapshot";
import { typographic } from "@/lib/text";
import type { Role } from "@/lib/permissions";
import type { LiveSnapshot } from "@/server/live/hub";
import type { Section, SectionName, SectionPush } from "@/server/live/sections";
import type { SetupCounts } from "./setup-list";

type First = { [K in SectionName]: Promise<Section<K>> };
type Held = { [K in SectionName]?: Section<K> };
type Live = {
  /** The board that came with the page, then the newest one. */
  firstBoard: Promise<LiveSnapshot>;
  slug: string;
  base: string;
  role: Role;
  userId: string;
  /** The public address, for table links and QR codes. */
  site: string;
  failing: boolean;
  first: First;
  held: Held;
  connected: boolean;
  onBoard: (listener: (b: LiveSnapshot) => void) => () => void;
  /** The newest board seen, its clock moved on to now. */
  lastBoard: () => LiveSnapshot | null;
};
const LiveContext = createContext<Live | null>(null);

/**
 * The staff area's one live connection, kept while people move between tabs (ADR-023).
 * It holds a copy of each tab's data, which the server replaces whenever it changes, so
 * opening a tab needs no trip to the server. `first` is the copy that came with the page.
 */
export function StaffLive({ slug, role, userId, site, first, firstBoard, children }: { slug: string; role: Role; userId: string; site: string; first: First; firstBoard: Promise<LiveSnapshot>; children: React.ReactNode }) {
  const router = useRouter();
  const [held, setHeld] = useState<Held>({});
  const [failing, setFailing] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const fails = useRef(0);
  const board = useRef<{ shot: LiveSnapshot; at: number } | null>(null);
  const listeners = useRef(new Set<(b: LiveSnapshot) => void>());

  const gotBoard = (b: LiveSnapshot) => {
    board.current = { shot: b, at: Date.now() };
    for (const tell of listeners.current) tell(b);
  };
  const gotSection = (s: SectionPush) => setHeld((h) => ({ ...h, [s.name]: newest(h[s.name] as Section | undefined, s as Section) }));
  const versions = () => Object.fromEntries(Object.entries(held).map(([name, s]) => [name, `${s.origin}.${s.seq}`]));
  const well = () => {
    fails.current = 0;
    setFailing(false);
  };

  const { connected } = useRealtime({
    slug,
    have: versions,
    enabled: !signedOut,
    onEvent: (name, data) => {
      well();
      if (name === "board") gotBoard(data as LiveSnapshot);
      else if (name === "section") gotSection(data as SectionPush);
      else if (name === "you" && (data as { role: Role }).role !== role) router.refresh(); // promoted or demoted: redraw what they may do
    },
    onDenied: () => setSignedOut(true),
    backup: async () => {
      try {
        const asked = new URLSearchParams({ ...versions(), v: board.current ? `${board.current.shot.origin}.${board.current.shot.seq}` : "" });
        const res = await fetch(`/api/staff/${slug}/live?${asked}`, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
        if (res.status === 401 || res.status === 404) return setSignedOut(true);
        if (!res.ok) throw new Error(String(res.status));
        const feed = (await res.json()) as { live?: LiveSnapshot; sections: SectionPush[] };
        well();
        if (feed.live) gotBoard(feed.live);
        feed.sections.forEach(gotSection);
      } catch {
        if (++fails.current >= 2) setFailing(true);
      }
    },
  });

  // What came with the page counts as held too, so connecting doesn't send it a second time.
  useEffect(() => {
    let current = true;
    for (const [name, p] of Object.entries(first) as [SectionName, Promise<Section>][]) p.then((s) => current && gotSection({ name, ...s } as SectionPush), () => {});
    firstBoard.then((b) => current && !board.current && gotBoard(b), () => {});
    return () => {
      current = false;
    };
  }, [first, firstBoard]);

  const value: Live = useMemo<Live>(
    () => ({
      slug,
      base: `/dashboard/${slug}`,
      role,
      userId,
      site,
      failing,
      first,
      firstBoard,
      held,
      connected,
      lastBoard: () => {
        // Its `now` moves on too, or order ages would show too young.
        const last = board.current;
        return last ? { ...last.shot, now: last.shot.now + Date.now() - last.at } : null;
      },
      onBoard: (listener) => {
        listeners.current.add(listener);
        const last = value.lastBoard(); // what arrived while another tab was open
        if (last) listener(last);
        return () => void listeners.current.delete(listener);
      },
    }),
    [slug, role, userId, site, failing, first, firstBoard, held, connected],
  );

  if (signedOut) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-8">
        <p role="alert" className="border-[1.5px] border-danger px-4 py-3 font-semibold text-danger">
          You no longer have access, so this screen has stopped.{" "}
          <a href={`/dashboard/${slug}`} className="underline">
            Sign in again
          </a>
        </p>
      </main>
    );
  }
  return (
    <LiveContext value={value}>{children}</LiveContext>
  );
}

/** Shown above every tab while the connection is down. */
export function ConnectionNotice() {
  return useStaff().failing ? (
    <p role="alert" className="mb-6 border-[1.5px] border-danger px-4 py-3 font-semibold text-danger print:hidden">
      Not connected. What you see may be out of date. Trying again…
    </p>
  ) : null;
}

/** The restaurant's name, kept current if someone renames it on another device. */
export function RestaurantName() {
  return typographic(useSection("restaurant").name);
}

export function useStaff(): Live {
  const live = use(LiveContext);
  if (!live) throw new Error("useStaff needs StaffLive above it");
  return live;
}

/** A tab's data, always the latest. Waits (Suspense) only until the first copy has arrived. */
export function useSection<K extends SectionName>(name: K): Section<K>["data"] {
  const { first, held } = useStaff();
  const start = use(first[name]) as Section<K>;
  return (newest(held[name] as Section | undefined, start as Section) as Section<K>).data;
}

/** What the setup checklist counts, from the tabs' live copies: no query. */
export function useSetupCounts(): SetupCounts {
  const menu = useSection("menu");
  const tables = useSection("tables");
  const team = useSection("team");
  return { categories: menu.length, items: menu.reduce((n, c) => n + c.items.length, 0), tables: tables.length, members: team.members.length };
}

/** The board to start from: the newest one this dashboard has seen, its clock moved on. */
export function useStartBoard(): LiveSnapshot {
  const { firstBoard, lastBoard } = useStaff();
  const first = use(firstBoard);
  const [start] = useState(() => {
    const last = lastBoard();
    return last && (last.origin !== first.origin || last.seq >= first.seq) ? last : first;
  });
  return start;
}

/** Calls back with every live board, also the one that arrived while the board's tab was closed. */
export function useBoardPushes(onBoard: (b: LiveSnapshot) => void): boolean {
  const live = useStaff();
  const got = useEffectEvent(onBoard);
  const { onBoard: listen } = live;
  useEffect(() => listen((b) => got(b)), [listen]);
  return live.connected;
}
