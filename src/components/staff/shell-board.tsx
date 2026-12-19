"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { Board } from "@/lib/live-state";
import { Count } from "./live-board";
import { useStaff } from "./staff-live";
import { useAlerts } from "./use-alerts";

/**
 * The live board as the header sees it, on every tab: for the counts on Floor and
 * Kitchen, the sound and the tab title. Read from the dashboard's copy; never waits.
 */
function useHeaderBoard(): Board | null {
  const { firstBoard, lastBoard, onBoard } = useStaff();
  const [board, setBoard] = useState<Board | null>(() => lastBoard()?.board ?? null);
  useEffect(() => {
    let current = true;
    firstBoard.then((b) => current && setBoard((cur) => cur ?? b.board), () => {});
    const stop = onBoard((b) => setBoard(b.board));
    return () => {
      current = false;
      stop();
    };
  }, [firstBoard, onBoard]);
  return board;
}

export type LiveTabName = "floor" | "kitchen";

/** Floor: open calls. Kitchen: orders nobody has accepted yet. Gold while someone waits. */
export function LiveTabCount({ tab }: { tab: LiveTabName }) {
  const board = useHeaderBoard();
  if (!board) return null;
  const n = tab === "floor" ? board.calls.length : board.orders.filter((o) => o.status === "placed").length;
  if (!n) return null;
  return (
    <>
      <Count n={n} tone="hot" />
      <span className="sr-only">{tab === "floor" ? (n === 1 ? " call waiting" : " calls waiting") : n === 1 ? " new order" : " new orders"}</span>
    </>
  );
}

/**
 * The sound switch, in the header so it rings on every tab. Also puts the waiting
 * count in the browser tab's title, for a screen that's behind another window.
 */
export function SoundToggle() {
  const board = useHeaderBoard();
  const waiting = board ? [...board.orders.filter((o) => o.status === "placed"), ...board.calls].map((x) => x.id) : [];
  const alerts = useAlerts(waiting);
  const n = waiting.length;

  useEffect(() => {
    // Next sets each page's own title on navigation; put the count back in front whenever it does.
    const apply = () => {
      const base = document.title.replace(/^\(\d+\) /, "");
      const want = n ? `(${n}) ${base}` : base;
      if (document.title !== want) document.title = want;
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      watch.disconnect();
      document.title = document.title.replace(/^\(\d+\) /, "");
    };
  }, [n]);

  return (
    <Button
      size="sm"
      onClick={alerts.toggle}
      className={cn("h-10", alerts.on ? "border-[1.5px] border-stock bg-transparent text-stock hover:bg-stock/10" : "bg-gold text-on-gold hover:bg-gold/85")}
    >
      {alerts.on ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
      {alerts.on ? "Sound on" : "Turn on sound"}
    </Button>
  );
}
