import type { Server } from "socket.io";

/** Runs once when the server starts. Under plain `next dev`/`next start` there is no Socket.IO and the app falls back to polling. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const [{ scheduleSweeps }, { systemDb }] = await Promise.all([import("@/server/housekeeping"), import("@/db/client")]);
  scheduleSweeps(systemDb);
  const io = (globalThis as { __restroIo?: Server }).__restroIo;
  if (!io) return;
  const { startRealtime } = await import("@/server/live/sockets");
  await startRealtime(io);
}
