/** `npm start`: the production server. Sets NODE_ENV the same way on Windows and Linux. */
process.env.NODE_ENV = "production";
await import("../server.mjs");
