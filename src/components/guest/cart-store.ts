"use client";

import { useMemo, useSyncExternalStore } from "react";

export type CartLine = { itemId: string; variantId?: string; qty: number };
export type Cart = Record<string, CartLine>;

const EMPTY: Cart = {};
export const lineKey = (itemId: string, variantId?: string) => `${itemId}:${variantId ?? ""}`;

/**
 * The cart lives in sessionStorage, per visit: a reload, a phone call or a
 * locked screen doesn't lose it, and two tabs stay in sync. useSyncExternalStore
 * keeps the server render empty and hydrates without a mismatch.
 */
function createStore(key: string) {
  let raw: string | null = null;
  let parsed: Cart = EMPTY;
  const listeners = new Set<() => void>();
  const read = (): Cart => {
    let r: string | null = null;
    try {
      r = sessionStorage.getItem(key);
    } catch {}
    if (r !== raw) {
      raw = r;
      try {
        parsed = r ? (JSON.parse(r) as Cart) : EMPTY;
      } catch {
        parsed = EMPTY;
      }
    }
    return parsed;
  };
  return {
    get: read,
    set(update: (c: Cart) => Cart) {
      const next = update(read());
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {}
      parsed = next;
      try {
        raw = sessionStorage.getItem(key);
      } catch {
        raw = null;
      }
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => e.key === key && l();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
  };
}

export function useCart(storageKey: string) {
  const store = useMemo(() => createStore(storageKey), [storageKey]);
  const cart = useSyncExternalStore(store.subscribe, store.get, () => EMPTY);
  return [cart, store.set] as const;
}

/** Random key that works on plain-http LAN testing too (randomUUID needs a secure context). */
export function newIdempotencyKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
