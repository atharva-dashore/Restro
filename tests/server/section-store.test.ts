import { describe, expect, it, vi } from "vitest";
import { newest } from "@/lib/snapshot";
import { sectionStore } from "@/server/live/section-store";

/** A fake database whose reads finish only when told to. */
function setup(watched = true) {
  let value = "v1";
  let clock = 1000;
  const gates: (() => void)[] = [];
  const pushed: string[] = [];
  const read = vi.fn(async () => {
    const seen = value; // a real read sees the data as it was when it started
    await new Promise<void>((r) => gates.push(r));
    return seen;
  });
  const store = sectionStore<string>({ origin: "a", read, push: (_, s) => pushed.push(s.data), watched: () => watched, now: () => clock });
  const flush = async () => {
    for (let i = 0; i < 20; i++) {
      gates.shift()?.();
      await Promise.resolve();
    }
  };
  return { store, read, pushed, flush, write: (v: string) => (value = v), later: (ms: number) => (clock += ms) };
}

describe("staff data kept in memory", () => {
  it("reads the database once, however many ask", async () => {
    const t = setup();
    const asks = [t.store.get("r"), t.store.get("r"), t.store.get("r")];
    await t.flush();
    await Promise.all(asks);
    expect((await t.store.get("r")).data).toBe("v1");
    expect(t.read).toHaveBeenCalledTimes(1);
  });

  it("pushes the new data after a change", async () => {
    const t = setup();
    const first = t.store.get("r");
    await t.flush();
    const { seq } = await first;
    t.write("v2");
    const done = t.store.changed("r");
    await t.flush();
    await done;
    expect(t.pushed).toEqual(["v2"]);
    expect((await t.store.get("r")).seq).toBeGreaterThan(seq);
  });

  it("never settles on a read that began before the change", async () => {
    const t = setup();
    const early = t.store.get("r"); // started with v1, still running
    t.write("v2");
    const done = Promise.all([t.store.changed("r"), t.store.changed("r")]);
    await t.flush();
    await Promise.all([early, done]);
    expect((await t.store.get("r")).data).toBe("v2");
    expect(t.read).toHaveBeenCalledTimes(2); // two changes waiting share one read
  });

  it("keeps what the page already read, unless it has something newer", async () => {
    const t = setup();
    expect(t.store.prime("r", "from page").data).toBe("from page");
    expect((await t.store.get("r")).data).toBe("from page");
    expect(t.read).not.toHaveBeenCalled();
    t.write("v2");
    const done = t.store.changed("r");
    await t.flush();
    await done;
    expect(t.store.prime("r", "stale page").data).toBe("v2");
    expect(t.store.peek("r")).toBe("v2");
  });

  it("doesn't read for a restaurant nobody is looking at", async () => {
    const t = setup(false);
    await t.store.changed("r");
    expect(t.read).not.toHaveBeenCalled();
  });

  it("checks the database again after ten minutes", async () => {
    const t = setup();
    for (const wait of [0, 9 * 60_000, 2 * 60_000]) {
      t.later(wait);
      const g = t.store.get("r");
      await t.flush();
      await g;
    }
    expect(t.read).toHaveBeenCalledTimes(2);
  });

  it("forgets its copy when the re-read fails, so nobody is served old data", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = false;
    const pushed: string[] = [];
    const store = sectionStore<string>({ origin: "a", read: async () => (fail ? Promise.reject(new Error("down")) : "ok"), push: (_, s) => pushed.push(s.data), watched: () => true });
    await store.get("r");
    fail = true;
    await store.changed("r");
    await expect(store.get("r")).rejects.toThrow("down");
    fail = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(pushed).toEqual(["ok"]); // tried again by itself
    log.mockRestore();
    vi.useRealTimers();
  });
});

it("keeps the newer copy, also across a server restart", () => {
  const s = (origin: string, seq: number, at: number) => ({ data: `${origin}${seq}`, origin, seq, at });
  expect(newest(undefined, s("a", 1, 1)).data).toBe("a1");
  expect(newest(s("a", 2, 1), s("a", 1, 9)).data).toBe("a2");
  expect(newest(s("a", 9, 1), s("b", 1, 5)).data).toBe("b1");
  expect(newest(s("b", 1, 5), s("a", 9, 1)).data).toBe("b1");
});
