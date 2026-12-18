import type { Snapshot } from "@/lib/snapshot";

/**
 * Keeps one kind of a restaurant's data (its menu, …) in memory, in step with the
 * database (ADR-023). Reading it costs no query; after a saved change it is read again
 * once and handed to `push`. Knows nothing about the database or sockets, so it can be tested alone.
 */
const REFRESH_MS = 10 * 60_000; // safety net for writes made outside the app
const IDLE_MS = 60 * 60_000;
const RETRY_MS = 5000;

export function sectionStore<T>(o: {
  /** Identifies this process; `seq` values are only comparable within one `origin`. */
  origin: string;
  read: (restaurantId: string) => Promise<T>;
  push: (restaurantId: string, snapshot: Snapshot<T>) => void;
  watched: (restaurantId: string) => boolean;
  now?: () => number;
}) {
  const now = o.now ?? Date.now;
  const kept = new Map<string, Snapshot<T>>();
  const running = new Map<string, Promise<Snapshot<T>>>();
  const queued = new Map<string, Promise<Snapshot<T>>>();
  let seq = 0;

  /** One read at a time per restaurant, so a later `seq` always holds later data. */
  function load(id: string): Promise<Snapshot<T>> {
    const already = running.get(id);
    if (already) return already;
    const at = now();
    const done = o
      .read(id)
      .then((data) => {
        const snapshot = { data, origin: o.origin, seq: ++seq, at };
        kept.set(id, snapshot);
        for (const [other, e] of kept) if (now() - e.at > IDLE_MS && !o.watched(other)) kept.delete(other);
        return snapshot;
      })
      .finally(() => running.delete(id));
    running.set(id, done);
    return done;
  }

  /** A read that starts after this moment. Several changes waiting for one share it. */
  function reload(id: string): Promise<Snapshot<T>> {
    const waiting = queued.get(id);
    if (waiting) return waiting;
    const next = (running.get(id) ?? Promise.resolve()).then(
      () => (queued.delete(id), load(id)),
      () => (queued.delete(id), load(id)),
    );
    queued.set(id, next);
    return next;
  }

  async function get(id: string): Promise<Snapshot<T>> {
    const waiting = queued.get(id) ?? running.get(id);
    if (waiting) return waiting;
    const e = kept.get(id);
    return e && now() - e.at < REFRESH_MS ? e : load(id);
  }

  /** Call after the change is committed. Never throws: the change itself is already saved. */
  async function changed(id: string, retry = true): Promise<void> {
    if (!kept.has(id) && !running.has(id) && !o.watched(id)) return; // nobody has it; the next reader loads it fresh
    try {
      o.push(id, await reload(id));
    } catch (err) {
      console.error("live data could not be re-read", err);
      kept.delete(id);
      if (retry) setTimeout(() => void changed(id, false), RETRY_MS).unref?.();
    }
  }

  /** Data the caller just read anyway (the page's own sign-in check). Used only if nothing newer is here. */
  function prime(id: string, data: T): Snapshot<T> {
    const e = kept.get(id);
    if (e || running.has(id) || queued.has(id)) return e ?? { data, origin: o.origin, seq: 0, at: 0 };
    const snapshot = { data, origin: o.origin, seq: ++seq, at: now() };
    kept.set(id, snapshot);
    return snapshot;
  }

  return { get, changed, prime, peek: (id: string) => kept.get(id)?.data, kept: (id: string) => kept.get(id), ids: () => [...kept.keys()] };
}
