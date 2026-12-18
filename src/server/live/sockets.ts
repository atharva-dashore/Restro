import "server-only";
import type { Server, Socket } from "socket.io";
import { GUEST_COOKIE, guestClaims } from "@/server/guest-cookie";
import { auth } from "@/server/auth";
import { findMembership } from "@/server/membership";
import { can, type Role } from "@/lib/permissions";
import { env } from "@/lib/env";
import { testOrigins } from "../../../server/test-origins.mjs";
import { connectRedisBus } from "./bus";
import { dropMemberHere, dropSessionHere, droppedSince, hub, liveSnapshot, receive, reloadHere, roomSize, rooms, visitSnapshot } from "./hub";
import { reloadSectionsHere, sectionChangedHere, sectionsSince, guestMenuSince } from "./sections";

/** How often a socket checks that its sign-in hasn't run out. From memory: the database must be able to sleep. */
const EXPIRY_CHECK_MS = 5 * 60_000;
/** One visit is one phone, maybe a few tabs. Stops one cookie from opening sockets without end. */
const MAX_PER_VISIT = 6;

type Who = { restaurantId: string; expiresAt: number; checkedAt: number } & ({ kind: "staff"; userId: string; sessionId: string; role: Role } | { kind: "guest"; visitId: string });

const cookieOf = (socket: Socket, name: string) => {
  const hit = socket.handshake.headers.cookie?.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit && decodeURIComponent(hit.slice(name.length + 1));
};

/** Same identity rules as the pages: staff by session + membership, guests by the signed visit cookie. */
async function identify(socket: Socket): Promise<Who | null> {
  const { slug } = socket.handshake.auth as { slug?: unknown };
  const checkedAt = Date.now();
  if (slug === undefined) {
    const c = guestClaims.decode(cookieOf(socket, GUEST_COOKIE));
    return c && { kind: "guest", restaurantId: c.r, visitId: c.s, expiresAt: c.e * 1000, checkedAt };
  }
  if (typeof slug !== "string" || slug.length > 60) return null;
  // Straight from the database, not the 5-minute signed copy: this answer stands for as long as the socket lives.
  const session = await auth.api.getSession({ headers: new Headers({ cookie: socket.handshake.headers.cookie ?? "" }), query: { disableCookieCache: true } });
  const member = session && (await findMembership(session.user.id, slug));
  if (!member || !can(member.role, "orders.handle")) return null;
  return { kind: "staff", restaurantId: member.id, userId: session.user.id, sessionId: session.session.id, role: member.role, expiresAt: new Date(session.session.expiresAt).getTime(), checkedAt };
}

/** Browsers always send Origin on WebSockets. Only our own pages may connect. */
export function originAllowed(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !URL.canParse(origin)) return false;
  return new URL(origin).host === host || [new URL(env.APP_URL).origin, ...testOrigins()].includes(new URL(origin).origin);
}

async function welcome(socket: Socket, who: Who) {
  if (who.kind === "staff") {
    const own = [rooms.member(who.restaurantId, who.userId), rooms.session(who.sessionId)];
    await socket.join([rooms.staff(who.restaurantId), ...own]);
    if (own.some((room) => droppedSince(room, who.checkedAt))) return void socket.disconnect(true); // access ended while we were checking
    socket.emit("you", { role: who.role });
    const { have } = socket.handshake.auth as { have?: unknown };
    const [board, sections] = await Promise.all([liveSnapshot(who.restaurantId), sectionsSince(who.restaurantId, have)]);
    socket.emit("board", board);
    for (const s of sections) socket.emit("section", s);
  } else {
    await socket.join([rooms.visit(who.visitId), rooms.guests(who.restaurantId)]); // joined first, so no change slips between
    socket.emit("visit", await visitSnapshot(who.restaurantId, who.visitId));
    const menu = guestMenuSince(who.restaurantId, (socket.handshake.auth as { have?: { menu?: unknown } }).have?.menu);
    if (menu) socket.emit("menu", menu);
  }
}

/** Called once at server start (src/instrumentation.ts) when the server has Socket.IO. */
export async function startRealtime(io: Server) {
  hub.io = io;
  io.use(async (socket, next) => {
    try {
      if (!originAllowed(socket.handshake.headers.origin, socket.handshake.headers.host)) return next(new Error("no_access"));
      const who = await identify(socket);
      if (!who) return next(new Error("no_access"));
      if (who.kind === "guest" && roomSize(rooms.visit(who.visitId)) >= MAX_PER_VISIT) return next(new Error("try_later"));
      socket.data.who = who;
      next();
    } catch (err) {
      console.error("socket sign-in failed", err);
      next(new Error("try_later"));
    }
  });
  io.on("connection", (socket) => {
    const fail = (err: unknown) => {
      console.error("socket failed", err);
      socket.disconnect(true); // the client reconnects and starts clean
    };
    void welcome(socket, socket.data.who as Who).catch(fail);
    // Leaving the team, a new role and signing out close the socket at once (dropMember, dropSession),
    // so only the passing of time is left to check. The browser reconnects and is identified again.
    const timer = setInterval(() => {
      if (Date.now() > (socket.data.who as Who).expiresAt) socket.disconnect(true);
    }, EXPIRY_CHECK_MS);
    socket.on("disconnect", () => clearInterval(timer));
  });

  if (env.REDIS_URL) {
    const quiet = (p: Promise<unknown>) => void p.catch((err) => console.error("live update failed", err));
    hub.bus = await connectRedisBus(
      env.REDIS_URL,
      hub.origin,
      (m) => {
        if (m.kind === "change") quiet(receive(m.restaurantId, m.change));
        else if (m.kind === "reload") quiet(reloadHere(m.restaurantId));
        else if (m.kind === "section") quiet(sectionChangedHere(m.name, m.restaurantId));
        else if (m.kind === "signout") dropSessionHere(m.sessionId);
        else dropMemberHere(m.restaurantId, m.userId);
      },
      () => {
        for (const id of [...hub.boards.keys()]) quiet(reloadHere(id));
        quiet(reloadSectionsHere());
      },
    );
  }
}
