import "server-only";
import { createClient } from "redis";
import type { Change } from "@/lib/live-state";
import type { SectionName } from "./sections";

export type BusMessage =
  | { kind: "change"; restaurantId: string; change: Change }
  | { kind: "reload"; restaurantId: string }
  | { kind: "section"; restaurantId: string; name: SectionName }
  | { kind: "signout"; sessionId: string }
  | { kind: "drop"; restaurantId: string; userId: string };

/** Carries live changes between server processes. With one server there is nothing to carry, so there is no bus. */
export type LiveBus = { send(message: BusMessage): void };

const CHANNEL = "restro:live";

/**
 * Redis pub/sub. Messages are not stored, so a dropped connection can miss some:
 * `onGap` runs after every reconnect and must discard what this process remembers.
 */
export async function connectRedisBus(url: string, origin: string, onMessage: (m: BusMessage) => void, onGap: () => void): Promise<LiveBus> {
  const pub = createClient({ url });
  const sub = pub.duplicate();
  const log = (err: unknown) => console.error("redis:", err instanceof Error ? err.message : err);
  pub.on("error", log);
  sub.on("error", log);
  let wasReady = false;
  sub.on("ready", () => {
    if (wasReady) onGap();
    wasReady = true;
  });
  await Promise.all([pub.connect(), sub.connect()]);
  await sub.subscribe(CHANNEL, (raw) => {
    const { from, message } = JSON.parse(raw) as { from: string; message: BusMessage };
    if (from !== origin) onMessage(message); // our own changes are already applied
  });
  return { send: (message) => void pub.publish(CHANNEL, JSON.stringify({ from: origin, message })).catch(log) };
}
