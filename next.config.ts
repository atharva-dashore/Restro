import type { NextConfig } from "next";
import { testOrigins } from "./server/test-origins.mjs";

const dev = process.env.NODE_ENV === "development";
const site = URL.canParse(process.env.APP_URL ?? "") ? new URL(process.env.APP_URL!) : null;
const https = site?.protocol === "https:";

/** Inline scripts stay allowed: nonces would make every page render per request (ADR-022). */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws: wss:" : https ? ` wss://${site!.host}` : ""}`, // older Safari doesn't count wss as 'self'
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" }, // table and invite links hold secrets: never tell other sites
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: { unoptimized: true }, // not used; closes the public image-resizing endpoint
  allowedDevOrigins: site ? [site.hostname] : [], // live reload while developing through a tunnel
  experimental: { serverActions: { bodySizeLimit: "200kb", allowedOrigins: testOrigins().map((o) => new URL(o).host) } },
  // Pages left open across a deploy reload instead of mixing old and new files.
  deploymentId: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 12),
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
