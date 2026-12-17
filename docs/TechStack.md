# Tech Stack

Every dependency, why it's here, and the phase it arrived in. Remove a dependency only together with this file.

## Runtime
- **Node.js 24**: the current LTS line; built-in `process.loadEnvFile` avoids a dotenv dependency.
- **Next.js 16.5.3** (App Router, `cacheComponents`, `partialPrefetching`): full-stack React with Server Components, Server Actions and fine-grained caching (ADR-001).
- **React 19.3**.
- **TypeScript 5** in strict mode.

## Data
- **Postgres** (hosted on Neon, Singapore): relational integrity, RLS for tenant isolation (ADR-003), mature and portable. Neon gives serverless scaling, a built-in pgbouncer pooler and database branches for previews.
- **drizzle-orm 0.45**: typed SQL-first ORM (ADR-004).
- **drizzle-kit 0.31** (dev): migration generation, plain SQL output.
- **postgres (postgres.js) 4.3**: fast driver. Queries are prepared (`src/db/client.ts`): one round trip instead of two, and Neon's pooler supports it.
- **zod 4**: runtime validation for env, form input and action payloads; one schema gives both types and checks.

## Realtime
- **socket.io / socket.io-client 4.8**: rooms, heartbeats and reconnects that we would otherwise write ourselves (ADR-018).
- **redis 6.4**: official client, loaded only when `REDIS_URL` is set.
- **Custom server** (`server.mjs`): WebSockets and the shared memory need one long-running process.

## Auth
- **better-auth 1.7**: staff identity and sessions; installed now, wired in phase 4 (ADR-008).

## Testing and tooling
- **vitest 5**: fast TS-native test runner.
- **@electric-sql/pglite**: real Postgres compiled to WASM; tests run the real migrations and RLS with no Docker on the dev machine.
- **tsx**: runs TS scripts (seed).
- **server-only**: makes the build fail if DB/env modules are imported into client code.
- **@types/node 24**: matches the Node 24 runtime (also resolved a vitest peer conflict).

## Styling and UI
- **Tailwind CSS 4.3** (with the turbopack loader), already in the scaffold.
- **radix-ui 1.8**: accessible primitives (Dialog for sheets, RadioGroup for sizes). Unified package, tree-shaken.
- **class-variance-authority 0.7** + **clsx 2** + **tailwind-merge 3**: component variants and the `cn()` class merger (the shadcn pattern; no CLI). ADR-012.
- **lucide-react**: icon set, one stroke style.
- **Fonts** via `next/font/google` (self-hosted at build): Bricolage Grotesque (variable, wdth/opsz) for names, bands and totals; Mukta for the interface (it has Devanagari for a Hindi release)
- **qrcode 1.5**: server-side SVG QR codes for table stickers (no client JS). ADR-015.
- Not adopted yet: **Motion** (CSS covers current motion; revisit for gesture sheets).

## Planned infrastructure (added when the phase needs it)
- **Managed Redis**: only when running several servers (ADR-018).
- **Sentry**: error tracking. **k6**: load tests.
- **Hosting**: a long-running Node host (Railway, Render, Fly.io or a VPS) in the database's region (ADR-018). **Cloudflare R2 or UploadThing** for menu photos.
- **Razorpay** (post-MVP): UPI, cards and wallets in India.
