# Codebase Guide

## Layout
```
server.mjs             Opens the port: Next.js + Socket.IO, clean shutdown
server/test-origins.mjs  Lets a VS Code tunnel through the cross-site checks while testing
server/guard.mjs       First defence: visitor address, flood limits, body size (ADR-022)
src/
  app/                 Next.js routes (App Router). Route groups planned: (guest) (staff) (auth) (marketing)
  db/
    schema/            Drizzle tables — one file per domain: auth, tenancy, menu, service (+ _shared helpers)
    client.ts          systemDb (owner, bypasses RLS) + withTenant() — server-only
    tenant.ts          runInTenant(): the RLS transaction wrapper (driver-agnostic, used by tests too)
    seed/demo.ts       Demo tenant, used by scripts/seed.ts and tests
  components/ui/       Shared interface parts (rules in DESIGN.md). Stateless; callers own order state
  components/staff/    Staff-area pieces: shell, nav, restaurant/item/table/team forms, row controls
  server/
    auth.ts            Better Auth config (server-only)
    session.ts         Data access layer: getSession, requireUser, requireStaff(slug), authorize(slug, action)
    actions/           Server Actions — thin: auth → Zod → service → cache tags/refresh
    services/          DB logic taking a db param, run in runInTenant; unit-tested on PGlite
    audit.ts, qr.ts, tags.ts, housekeeping.ts (daily clean-up)
  components/guest/    Guest app (menu + cart + status), welcome and goodbye screens, feedback, sessionStorage cart store
  app/r/[slug]/t/[token]/   The QR page.   app/api/guest/state/   Status backup
  server/guest-context.ts   Cached QR + menu reads, cookie → guest, client IP
  server/guest-cookie.ts, lib/guest-claims.ts   Signed visit cookie (pure codec in lib for tests)
  server/rate-limit.ts      hit(db, key, LIMITS.x): DB fixed-window limiter
  server/live/              Live state in memory, sockets, optional Redis bus (ADR-018); `sections.ts`: tabs' data in memory (ADR-023)
  components/staff/staff-live.tsx   The dashboard's one live connection and its copy of each tab's data
  components/staff/*-tab.tsx        Floor, Kitchen (and Setup) in `live-tab.tsx`; Tables, Team, Settings, Feedback: client tabs reading `useSection`; `tab-skeleton.tsx` is their placeholder
  components/staff/floor-board.tsx  Floor: calls rail + open tables
  components/staff/kitchen-board.tsx Kitchen: the three lanes (`LANES`: stage, button, next stage, head colour)
  components/staff/live-board.tsx   What both share: `useBoardWork` (board, taps, notice), `NoticeBar`, `CountStrip`, `Count`, `age`
  components/staff/shell-board.tsx  Header parts on every tab: tab counts, sound switch, title count
  lib/fingerprint.ts                What an edit form shows, as text, to detect someone else's change (dishes, restaurant details)
  lib/table-url.ts                  A table's QR link and QR options, shared by the server's print sheet and the browser
  lib/guest-menu.ts                 What guests see of the menu (`toGuestMenu`) and its fingerprint, for the page and the live pushes (ADR-024)
  instrumentation.ts   Connects the sockets from server.mjs to the app at start-up
  proxy.ts             Optimistic sign-in gate for /dashboard and /onboarding (not the security check)
  app/(auth)/          /sign-in, /sign-up      app/onboarding/   app/dashboard/[slug]/…   app/invite/[token]/
  lib/
    env.ts             Zod-validated env — server-only
    tokens.ts          Random URL-safe tokens (QR)
    money.ts           formatPaise() — the only paise → ₹ string conversion
    text.ts            typographic() — curly quotes for display names
    cn.ts              cn() class merger
    theme/accent.ts    Tenant accent → CSS variables (contrast-checked)
drizzle/               SQL migrations (0000 generated, 0001 custom RLS) + meta
scripts/seed.ts        `npm run db:seed`, the demo tenant (refuses to run in production)
scripts/db-check.ts    `npm run db:check`, the live isolation smoke test
scripts/db-migrate.ts  `npm run db:migrate`; runs on plain Node, so no dev packages and `.ts` in its imports
scripts/db-url.ts      Tooling DB URL (direct host for migrations)
src/app/api/health/    Readiness probe
tests/                 Vitest; helpers/pglite.ts creates a migrated in-memory Postgres
docs/                  The documentation set (keep current — see CLAUDE.md)
```

## Patterns
- **Visitor address**: only `clientIp()`. Never read `X-Forwarded-For`.
- **New public action**: add a limit to `LIMITS` and think of 100 phones behind one address.
- **Tenant access**: `await withTenant(restaurantId, async (tx) => tx.select()...)`. Pass `tx` into repository functions; never create nested transactions.
- **Identity first**: derive `restaurantId` from the session or a verified cookie, never from input.
- **Server-only modules** import `"server-only"` so a client import fails the build.
- **Schema helpers**: `id()`, `timestamps`, `restaurantRef()`; composite FKs for intra-tenant references.
- **Testing DB code**: `createTestDb()` from `tests/helpers/pglite.ts` runs the real migrations; `seedDemo(db, slug)` creates a tenant.
- **Effects on a page you can leave**: Next keeps a left page hidden (React `<Activity>`), so its effect cleanups run on every tab switch and its setups run again on return, while `useState` and refs survive. A cleanup that closes something (an `AudioContext`, a socket) must clear its ref and must be safe to run twice; the code that uses the thing makes it again when it is missing (see `use-alerts.ts`).

## UI conventions
- **Tokens** are CSS variables in `globals.css`, exposed to Tailwind via `@theme inline` (`bg-spot`, `bg-surface`, `text-tone-4`…). Never hard-code a hex in a component.
- **Colour rules**: `tone-3` is never text; secondary text is `tone-4`. Gold only means "in your order". Text on `bg-spot` or `bg-key` is `text-stock`.
- **Utilities**: `font-display-tight` (names, bands, headings, totals), `rule-double` (use `LabelFrame`), `select-arrow`.
- **Light only.** Keep a guest preview inside a `TenantScope` so it gets the restaurant's colour.
- **States**: `loading` (work in progress) and `disabled` (not possible) are different; use the Button prop, not `disabled` + "…".
- **Tenant colour**: wrap guest routes in `<TenantScope accent={restaurant.accent}>`; never use the raw accent.
- **Variants** with `cva`; merge classes with `cn()`. Client components only where there's interaction (`"use client"` at the top).
- **Mobile**: hit targets ≥ 40 px for primary controls; inputs ≥ 16 px; bottom-fixed UI goes in `<BottomDock>` (safe-area aware). `hover:` is already hover-device-only in Tailwind 4.
- **Motion**: CSS transitions with `ease-out` / `ease-drawer`; enter states via `starting:`; reduced motion is handled globally.
- The design direction lives in `DESIGN.md`. Never copy them into shipped code.

## Staff-area conventions
- **Pages**: a sync `Page` renders `<Suspense>` around an async component that awaits `params` and calls `requireStaff(slug)`. Cache Components requires request data behind Suspense.
- **Actions**: bind the slug and ids (`action.bind(null, slug, id)`), never a restaurant id. Re-check with `authorize(slug, "menu.edit")` and validate ids with `z.uuid()`.
- **Forms**: `useActionState` + `SubmitButton`. Echo `values` back, or use controlled fields, because React resets forms after an action.
- **Destructive actions**: `ConfirmDelete` (two-step, no browser dialogs). Row actions use `RowAction` / `SwitchAction`.
- **Tests**: service tests in `tests/server/`; `makeUser()` inserts an auth user; `server-only` is aliased to a stub in vitest.
- **Dev smoke helper**: `tsx scripts/dev-attach.ts <email> <slug> <name>` gives a signed-up test user a restaurant; `--cleanup <email>` removes both. Refuses to run in production.

## Live board conventions
- Data: `services/live.ts` (load once, changes) → `lib/live-state.ts` (pure: apply a change, build the views) → `server/live/hub.ts` (memory, push). Sockets: `server/live/sockets.ts`. Client: `components/use-realtime.ts` (socket + backup), used by `use-live-board.ts` and the guest app.
- Screens: `dashboard/[slug]/page.tsx` → `FloorTab` → `floor-board.tsx`; `dashboard/[slug]/kitchen/page.tsx` → `KitchenTab` → `kitchen-board.tsx`. Both start from `useStartBoard` and share `useBoardWork` (`live-board.tsx`). `LANES` in `kitchen-board.tsx` maps each stage to its lane, button and next stage.
- The header (`shell-board.tsx`) reads the newest board via `onBoard` / `lastBoard`, never suspends, and owns the sound (`useAlerts`) and the title count. Keep exactly one `SoundToggle` mounted.
- Every write that affects the board must call `announce(restaurantId, change)` after it commits, or `announceReload` when the change is hard to describe. Never before the commit.
- Never read the live board from the database in a page: use `liveSnapshot` / `visitSnapshot`.
- **Giving a tab a live copy** (done for every tab): add a reader to `server/live/sections.ts`, pass its first copy in `staff-shell.tsx`, call `sectionChanged(name, restaurantId)` after **every** commit that touches the data, read it with `useSection(name)` in a client component, and keep the page free of data. A forgotten `sectionChanged` leaves old data on screens.
- Restart `npm run dev` after editing `src/server/live/*`, `src/instrumentation.ts` or `server.mjs`. They start once and don't hot-reload.
- Status rules live only in `lib/orders.ts`. Route Handlers use `staffForApi` (status codes), pages use `requireStaff` (redirects).
- Dates shown to staff: `shortDateTime(at, restaurant.timezone)`.

## Guest-flow conventions
- Guest identity is always `guestFor(slug, token)`, never ids from the client. Prices are always recomputed server-side.
- Cached reads (`'use cache'`) must tag every tenant they depend on. Any staff action that changes them calls `updateTag` for the same tag.
- Clock reads in request code go after `await connection()` (Cache Components flags `Date.now()` during prerender).
- In raw `sql``` fragments, bind timestamps as `date.toISOString()` + `::timestamptz`. postgres.js and PGlite bind `Date` differently.

## Scripts
Scripts are `.ts` with an `async function main()`. tsx loads them as CommonJS, so there's no top-level await, and `.mts` breaks `export *` from the schema.

## Naming
- Tables plural snake_case; enums `snake_case` type names; TS camelCase fields.
- Money fields end in `Minor`.
- Files are kebab-case; React components are PascalCase.
