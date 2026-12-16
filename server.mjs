/**
 * The app server: Next.js and Socket.IO in one long-running Node process (ADR-018).
 * This file only opens the port. Who may connect and what they receive is in
 * src/server/live/, started by src/instrumentation.ts.
 */
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);

const http = createServer();
const io = new Server(http, {
  path: "/realtime",
  serveClient: false,
  transports: ["websocket"], // no long-polling: it needs sticky sessions behind a load balancer
  destroyUpgrade: false, // other upgrades are handled below
  maxHttpBufferSize: 4096, // clients only listen; nothing large is ever sent to us
  perMessageDeflate: { threshold: 1024 },
});
globalThis.__restroIo = io; // instrumentation picks it up inside the Next.js bundle

// Next.js starts listening for its own sockets (hot reload) only after the first page request. One that
// arrives earlier, as browsers do right after a restart, would hang, and browsers open sockets one at a
// time, so ours would wait behind it. Next.js therefore listens on `nextSockets`, which never opens a
// port; we forward to it and close what nobody answers.
const nextSockets = createServer();
const app = next({ dev, port, httpServer: nextSockets });
const handle = app.getRequestHandler();
await app.prepare();

// Both added after Socket.IO, which answers /realtime itself.
const ours = (url = "") => url.startsWith("/realtime/");
http.on("request", (req, res) => {
  if (!ours(req.url)) void handle(req, res);
});
http.on("upgrade", (req, socket, head) => {
  if (ours(req.url)) return;
  if (!dev || !nextSockets.emit("upgrade", req, socket, head)) return socket.destroy();
  setTimeout(() => socket.bytesWritten === 0 && socket.destroy(), 3000);
});
http.listen(port, () => console.log(`> Restro on http://localhost:${port} (${dev ? "development" : "production"})`));

for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    io.close(); // also closes the HTTP server; browsers reconnect to the next instance
    setTimeout(() => process.exit(0), 3000).unref();
  });
