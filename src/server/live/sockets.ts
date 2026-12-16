import "server-only";
import type { Server, Socket } from "socket.io";
import { GUEST_COOKIE, guestClaims } from "@/server/guest-cookie";
import { auth } from "@/server/auth";
import { findMembership } from "@/server/membership";
import { can } from "@/lib/permissions";
import { env } from "@/lib/env";
import { connectRedisBus } from "./bus";
import { dropMemberHere, hub, liveSnapshot, receive, reloadHere, roomSize, rooms, visitSnapshot } from "./hub";

/** Leaving a team or an expired cookie ends a socket within this time even if nobody tells us. */
const RECHECK_MS = 5 * 60_000;
/** One visit is one phone, maybe a few tabs. Stops one cookie from opening sockets without end. */
const MAX_PER_VISIT = 6;

type Who = { kind: "staff"; restaurantId: string; userId: string } | { kind: "guest"; restaurantId: string; visitId: string };

const cookieOf = (socket: Socket, name: string) => {
  const hit = socket.handshake.headers.cookie?.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit && decodeURIComponent(hit.slice(name.length + 1));
};

/** Same identity rules as the pages: staff by session + membership, guests by the signed visit cookie. */
async function identify(socket: Socket): Promise<Who | null> {
  const { slug } = socket.handshake.auth as { slug?: unknown };
  if (slug === undefined) {
    const c = guestClaims.decode(cookieOf(socket, GUEST_COOKIE));
    return c && { kind: "guest", restaurantId: c.r, visitId: c.s };
  }
  if (typeof slug !== "string" || slug.length > 60) return null;
  const session = await auth.api.getSession({ headers: new Headers({ cookie: socket.handshake.headers.cookie ?? "" }) });
  const member = session && (await findMembership(session.user.id, slug));
  return member && can(member.role, "orders.handle") ? { kind: "staff", restaurantId: member.id, userId: session.user.id } : null;
}

/** Browsers always send Origin on WebSockets. Only our own pages may connect. */
export function originAllowed(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !URL.canParse(origin)) return false;
  return new URL(origin).host === host || new URL(origin).origin === new URL(env.APP_URL).origin;
}

async function welcome(socket: Socket, who: Who) {
  if (who.kind === "staff") {
    await socket.join([rooms.staff(who.restaurantId), rooms.member(who.restaurantId, who.userId)]);
    socket.emit("board", await liveSnapshot(who.restaurantId));
  } else {
    await socket.join(rooms.visit(who.visitId));
    socket.emit("visit", await visitSnapshot(who.restaurantId, who.visitId));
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
    const timer = setInterval(() => {
      identify(socket).then((still) => !still && socket.disconnect(true), () => {}); // database hiccup: keep the socket, try again next time
    }, RECHECK_MS);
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
        else dropMemberHere(m.restaurantId, m.userId);
      },
      () => {
        for (const id of [...hub.boards.keys()]) quiet(reloadHere(id));
      },
    );
  }
}
