/**
 * First line of defence, before any page or database work (ADR-022): who is calling,
 * how often, and how much they send. In memory, per process; the finer limits per
 * account, table and visit are in the database (src/server/rate-limit.ts).
 */
import { isIP } from "node:net";

/** Set by this server on every request, never by the caller. The only address the app trusts. */
export const IP_HEADER = "x-restro-ip";

/** Orders and forms are a few KB. Photos will need their own upload route. */
export const MAX_BODY_BYTES = 256 * 1024;

const clean = (ip) => ip?.trim().replace(/^::ffff:(?=\d+\.)/i, "");
const LOOPBACK = /^(127\.|::1$)/;
const PRIVATE = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[cd]|fe[89ab])/i;

/**
 * The visitor's address. `header` is the one our own proxy sets. If a list arrives, the
 * last entry is the one the proxy added; earlier ones can be made up by the visitor.
 * @param {{ headers: Record<string, string | string[] | undefined>, socket: { remoteAddress?: string } }} req
 * @param {string | undefined} header
 * @returns {{ ip: string, shared: boolean }} `shared`: this is a proxy's address, not one visitor's.
 */
export function visitor(req, header) {
  const sent = header && req.headers[header];
  const ip = clean(String(sent ?? "").split(",").at(-1));
  if (ip && isIP(ip)) return { ip, shared: false };
  const direct = clean(req.socket.remoteAddress) ?? "";
  return { ip: isIP(direct) ? direct : "0.0.0.0", shared: !isIP(direct) || PRIVATE.test(direct) };
}

/** One home or phone owns a whole IPv6 /64, so count those together. @param {string} ip */
export function bucketOf(ip) {
  if (isIP(ip) !== 6) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * Token bucket per address: `burst` at once, then `perSecond`. Memory is bounded.
 * @param {{ burst: number, perSecond: number, maxKeys?: number }} limits
 */
export function rateBucket({ burst, perSecond, maxKeys = 50_000 }) {
  /** @type {Map<string, { tokens: number, at: number }>} */
  const seen = new Map();
  return {
    /** @param {string} key */
    take(key, now = Date.now()) {
      const b = seen.get(key);
      const tokens = b ? Math.min(burst, b.tokens + ((now - b.at) / 1000) * perSecond) : burst;
      seen.delete(key); // re-added below, so the map stays ordered by last use
      const ok = tokens >= 1;
      seen.set(key, { tokens: ok ? tokens - 1 : tokens, at: now });
      for (const [k, old] of seen) {
        const refilled = now - old.at > (burst / perSecond) * 1000;
        if (!refilled && seen.size <= maxKeys) break;
        seen.delete(k);
      }
      return ok;
    },
    get size() {
      return seen.size;
    },
  };
}

/** Ends a request that sends more than `max`, also when it doesn't announce its size. */
export function capBody(req, max = MAX_BODY_BYTES) {
  if (Number(req.headers["content-length"] ?? 0) > max) return false;
  let total = 0;
  const push = req.push;
  req.push = (chunk, encoding) => {
    if (chunk && (total += chunk.length) > max) {
      req.destroy();
      return false;
    }
    return push.call(req, chunk, encoding);
  };
  return true;
}

/**
 * Limits are sized for a full restaurant on one Wi-Fi, which is a single address:
 * about 100 phones opening the menu together. Files under /_next/static aren't counted.
 * @param {{ header?: string, enabled: boolean }} options
 */
export function createGuard({ header, enabled }) {
  const pages = rateBucket({ burst: 400, perSecond: 15 });
  const joins = rateBucket({ burst: 400, perSecond: 10 });
  const MAX_SOCKETS_PER_IP = 600;
  const MAX_SOCKETS = 10_000;
  /** @type {Map<string, number>} */
  const open = new Map();
  let total = 0;
  let warned = false;

  const identify = (req) => {
    const who = visitor(req, header);
    req.headers[IP_HEADER] = who.ip; // replaces anything the caller sent
    if (enabled && who.shared && !warned && !LOOPBACK.test(who.ip)) {
      warned = true;
      console.warn("Visitors arrive through a proxy but CLIENT_IP_HEADER is not set: flood limits are off and sign-in limits are shared by everyone. See docs/Deployment.md.");
    }
    return { key: bucketOf(who.ip), counted: enabled && !who.shared };
  };

  return {
    /** @returns {number} 0 = go ahead, otherwise the HTTP status to answer with. */
    request(req) {
      const { key, counted } = identify(req);
      if (counted && !req.url?.startsWith("/_next/static/") && !pages.take(key)) return 429;
      if (req.method !== "GET" && req.method !== "HEAD" && !capBody(req)) return 413;
      return 0;
    },
    socket(req) {
      const { key, counted } = identify(req);
      if (total >= MAX_SOCKETS) return false;
      return !counted || ((open.get(key) ?? 0) < MAX_SOCKETS_PER_IP && joins.take(key));
    },
    /** Counts an accepted socket. Call the returned function when it closes. */
    opened(req) {
      const key = bucketOf(String(req.headers[IP_HEADER] ?? ""));
      total++;
      open.set(key, (open.get(key) ?? 0) + 1);
      return () => {
        total--;
        const left = (open.get(key) ?? 1) - 1;
        if (left > 0) open.set(key, left);
        else open.delete(key);
      };
    },
  };
}
