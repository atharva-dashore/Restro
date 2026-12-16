"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const REPEAT_MS = 30_000;
const PREF = "restro:staff-sound";

/** Two short rising notes. Synthesised, so there is no audio file to load. */
function chime(ctx: AudioContext) {
  [880, 1175].forEach((hz, i) => {
    const t = ctx.currentTime + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.42);
  });
}

/**
 * Sound for things nobody has picked up yet (`waiting`: ids of new orders and open
 * calls): once when one arrives, then every 30 s until it's handled. Browsers only
 * allow sound after a tap, so a remembered "on" arms itself on the first tap. While
 * on, the screen is kept awake (tablet on the counter).
 */
export function useAlerts(waiting: string[]) {
  const [on, setOn] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const known = useRef<Set<string> | null>(null);
  const key = waiting.join(",");

  const arm = useCallback(() => {
    if (!ctx.current || ctx.current.state === "closed") ctx.current = new AudioContext();
    void ctx.current.resume();
    setOn(true);
  }, []);

  useEffect(() => {
    if (localStorage.getItem(PREF) !== "on") return;
    // `click`, after any button's own handler: tapping the sound button itself then just turns it on once.
    const first = () => {
      if (localStorage.getItem(PREF) === "on") arm();
    };
    window.addEventListener("click", first, { once: true });
    return () => window.removeEventListener("click", first);
  }, [arm]);

  useEffect(() => () => void ctx.current?.close(), []);

  useEffect(() => {
    const ids = key ? key.split(",") : [];
    const fresh = known.current !== null && ids.some((id) => !known.current!.has(id));
    known.current = new Set(ids);
    if (!on || !ids.length) return;
    const ring = () => ctx.current && chime(ctx.current);
    if (fresh) ring();
    const id = setInterval(ring, REPEAT_MS);
    return () => clearInterval(id);
  }, [key, on]);

  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const hold = async () => {
      if (document.hidden) return;
      const l = await navigator.wakeLock.request("screen").catch(() => null);
      if (stopped) void l?.release();
      else lock = l;
    };
    void hold();
    document.addEventListener("visibilitychange", hold); // the browser drops the lock when hidden
    return () => {
      stopped = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", hold);
    };
  }, [on]);

  return {
    on,
    toggle() {
      localStorage.setItem(PREF, on ? "off" : "on");
      if (on) return setOn(false);
      arm();
      if (ctx.current) chime(ctx.current); // proof that it works
    },
  };
}
