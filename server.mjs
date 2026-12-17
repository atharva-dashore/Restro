/**
 * The app server: Next.js and Socket.IO in one long-running Node process (ADR-018).
 * This file only opens the port. Who may connect and what they receive is in
 * src/server/live/, started by src/instrumentation.ts.
 */
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { createGuard } from "./server/guard.mjs";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);

/** Railway's public edge always overwrites X-Real-IP. Any other proxy: set CLIENT_IP_HEADER (docs/Deployment.md). */
const ipHeader = (process.env.CLIENT_IP_HEADER || (process.env.RAILWAY_ENVIRONMENT_ID ? "x-real-ip" : "")).toLowerCase() || undefined;
const guard = createGuard({ header: ipHeader, enabled: !dev });

const http = createServer({
  headersTimeout: 20_000, // slow senders can't hold connections open
  requestTimeout: 30_000,
  keepAliveTimeout: 75_000, // longer than a proxy's, or it may reuse a connection we just closed (502)
});
const io = new Server(http, {
  path: "/realtime",
  serveClient: false,
  transports: ["websocket"], // no long-polling: it needs sticky sessions behind a load balancer
  destroyUpgrade: false, // other upgrades are handled below
  maxHttpBufferSize: 4096, // clients only listen; nothing large is ever sent to us
  perMessageDeflate: { threshold: 1024 },
  allowRequest: (req, done) => done(null, guard.socket(req)),
});
io.engine.on("connection", (socket) => socket.on("close", guard.opened(socket.request)));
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
  if (ours(req.url)) return;
  const refused = guard.request(req);
  if (refused) {
    res.writeHead(refused, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", Connection: "close", ...(refused === 429 ? { "Retry-After": "10" } : {}) });
    return res.end(refused === 429 ? "Too many requests. Please wait a few seconds and reload." : "That is too large.");
  }
  handle(req, res).catch((err) => {
    console.error("request failed", err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
http.on("upgrade", (req, socket, head) => {
  if (ours(req.url)) return;
  if (!dev || !nextSockets.emit("upgrade", req, socket, head)) return socket.destroy();
  setTimeout(() => socket.bytesWritten === 0 && socket.destroy(), 3000);
});
http.listen(port, () => console.log(`> Restro on http://localhost:${port} (${dev ? "development" : "production"})`));

// Deploys stop the old process with SIGTERM: finish what is running, then leave. Browsers reconnect to the new one.
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    setTimeout(() => process.exit(0), 10_000).unref();
    void io.close(() => process.exit(0)); // also closes the HTTP server once open requests are answered
    setInterval(() => http.closeIdleConnections(), 200).unref(); // proxies keep theirs open otherwise
  });
