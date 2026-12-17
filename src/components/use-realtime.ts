"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { io } from "socket.io-client";

const BACKUP_AFTER_MS = 3000;
const BACKUP_EVERY_MS = 8000;
const RETRY_REFUSED_MS = 10_000;

/**
 * One live connection to our server (src/server/live/sockets.ts). The server sends the
 * current state on every connect, so nothing is missed across a reconnect. While the
 * socket is down (blocked network, restart), `backup` is called every few seconds instead.
 */
export function useRealtime<T>({ slug, event, enabled = true, onData, onDenied, backup }: {
  /** Staff: the restaurant. Guests leave it out; the visit cookie says who they are. */
  slug?: string;
  event: "board" | "visit";
  enabled?: boolean;
  onData: (data: T) => void;
  /** The server knows us and says no. The connection stays closed. */
  onDenied: () => void;
  backup: () => Promise<void>;
}): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const data = useEffectEvent(onData);
  const denied = useEffectEvent(onDenied);
  const fallback = useEffectEvent(backup);

  useEffect(() => {
    if (!enabled) return;
    const socket = io({ path: "/realtime", transports: ["websocket"], auth: slug === undefined ? {} : { slug }, forceNew: true, reconnectionDelayMax: 10_000 });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const poll = async () => {
      if (!document.hidden || slug !== undefined) await fallback(); // a guest's pocketed phone stays quiet
      if (!stopped && !socket.connected) timer = setTimeout(poll, BACKUP_EVERY_MS);
    };
    const down = () => {
      if (stopped) return; // our own goodbye also ends up here
      setConnected(false);
      timer ??= setTimeout(poll, BACKUP_AFTER_MS);
    };
    const up = () => {
      clearTimeout(timer);
      timer = undefined;
      setConnected(true);
    };
    const reconnectLater = (ms: number) => {
      clearTimeout(retry);
      retry = setTimeout(() => socket.connect(), ms);
    };

    socket.on("connect", up);
    socket.on("disconnect", (reason) => {
      down();
      if (reason === "io server disconnect") reconnectLater(500); // the library doesn't retry these; the server decides again
    });
    socket.on("connect_error", (err) => {
      if (err.message === "no_access") {
        stopped = true;
        clearTimeout(timer);
        return denied();
      }
      down();
      if (!socket.active) reconnectLater(RETRY_REFUSED_MS);
    });
    socket.on(event, (d: T) => data(d));

    const wake = () => {
      if (!document.hidden && !stopped && !socket.connected) socket.connect();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", wake);
      socket.disconnect();
      setConnected(false);
    };
  }, [slug, event, enabled]);

  return { connected };
}
