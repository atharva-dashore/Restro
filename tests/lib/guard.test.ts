import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { bucketOf, capBody, createGuard, IP_HEADER, rateBucket, visitor } from "../../server/guard.mjs";

const from = (remoteAddress: string, headers: Record<string, string> = {}) => ({ headers, socket: { remoteAddress }, method: "GET", url: "/" });

describe("who is calling", () => {
  it("ignores forwarding headers unless our proxy's header is configured", () => {
    expect(visitor(from("203.0.113.9", { "x-forwarded-for": "1.1.1.1" }), undefined)).toEqual({ ip: "203.0.113.9", shared: false });
    expect(visitor(from("10.0.0.2", { "x-real-ip": "203.0.113.9" }), "x-real-ip")).toEqual({ ip: "203.0.113.9", shared: false });
  });
  it("uses the entry the proxy added, not the ones the visitor made up", () => {
    expect(visitor(from("10.0.0.2", { "x-forwarded-for": "1.1.1.1, 203.0.113.9" }), "x-forwarded-for").ip).toBe("203.0.113.9");
  });
  it("marks a proxy's own address as shared, and survives nonsense", () => {
    expect(visitor(from("::ffff:100.64.0.3"), undefined)).toEqual({ ip: "100.64.0.3", shared: true });
    expect(visitor(from("10.0.0.2", { "x-real-ip": "<script>" }), "x-real-ip")).toEqual({ ip: "10.0.0.2", shared: true });
  });
  it("counts an IPv6 network as one", () => {
    expect(bucketOf("2001:db8:1:2:aaaa::1")).toBe(bucketOf("2001:0db8:0001:0002:ffff:1:2:3"));
    expect(bucketOf("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(bucketOf("203.0.113.9")).toBe("203.0.113.9");
  });
  it("replaces an address header sent by the visitor", () => {
    const req = from("203.0.113.9", { [IP_HEADER]: "6.6.6.6" });
    createGuard({ enabled: true }).request(req);
    expect(req.headers[IP_HEADER]).toBe("203.0.113.9");
  });
});

describe("flood limits", () => {
  it("allows a burst, then refills with time, per address", () => {
    const b = rateBucket({ burst: 3, perSecond: 1 });
    expect([1, 2, 3, 4].map(() => b.take("a", 0))).toEqual([true, true, true, false]);
    expect(b.take("b", 0)).toBe(true);
    expect(b.take("a", 1000)).toBe(true);
    expect(b.take("a", 1000)).toBe(false);
  });
  it("forgets idle addresses and never grows past its limit", () => {
    const b = rateBucket({ burst: 2, perSecond: 1, maxKeys: 100 });
    for (let i = 0; i < 1000; i++) b.take(`k${i}`, 0);
    expect(b.size).toBeLessThanOrEqual(100);
    b.take("later", 10_000);
    expect(b.size).toBe(1);
  });
  it("answers 429 to a flood but keeps serving static files and other people", () => {
    const g = createGuard({ enabled: true });
    const answers = Array.from({ length: 500 }, () => g.request(from("203.0.113.9")));
    expect(answers[0]).toBe(0);
    expect(answers.at(-1)).toBe(429);
    expect(g.request({ ...from("203.0.113.9"), url: "/_next/static/x.js" })).toBe(0);
    expect(g.request(from("203.0.113.10"))).toBe(0);
  });
  it("doesn't block everyone when a proxy hides the visitors", () => {
    const g = createGuard({ enabled: true });
    expect(Array.from({ length: 1000 }, () => g.request(from("100.64.0.3"))).every((s) => s === 0)).toBe(true);
  });
  it("limits open sockets per address and frees them on close", () => {
    const g = createGuard({ enabled: false });
    const req = from("203.0.113.9");
    expect(g.socket(req)).toBe(true);
    g.opened(req)();
    expect(g.socket(req)).toBe(true);
  });
});

describe("body size", () => {
  it("refuses an announced size, and cuts off a body that hides its size", async () => {
    const got: number[] = [];
    const server = createServer((req, res) => {
      if (!capBody(req, 1000)) return res.writeHead(413).end();
      let n = 0;
      req.on("data", (c) => (n += c.length));
      req.on("error", () => {});
      req.on("end", () => (got.push(n), res.end("ok")));
    }).listen(0);
    const port = (server.address() as AddressInfo).port;
    const post = (size: number, chunked: boolean) =>
      new Promise<number | "cut">((done) => {
        const r = request({ port, method: "POST", headers: chunked ? { "transfer-encoding": "chunked" } : { "content-length": size } }, (res) => (res.resume(), done(res.statusCode!)));
        r.on("error", () => done("cut"));
        r.end(Buffer.alloc(size));
      });
    expect(await post(900, false)).toBe(200);
    expect(await post(900, true)).toBe(200);
    expect(await post(5000, false)).toBe(413);
    expect(await post(50_000, true)).toBe("cut");
    expect(got).toEqual([900, 900]);
    server.closeAllConnections();
    server.close();
  });
});
