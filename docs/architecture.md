# Architecture

## Overview
```
 Guest phone ──QR──▶  Next.js 16 app (App Router, Server Components, Server Actions)
 Staff browser ────▶   ├─ (guest)   /r/[slug]/t/[token]   mobile-first ordering
                       ├─ (staff)   /dashboard            live orders & requests
                       ├─ (auth)    signup / login
                       └─ data access layer (src/db, src/server)
                               │  withTenant(): SET LOCAL ROLE + app.restaurant_id
                               ▼
                         Postgres (Neon, pooled) ── RLS per restaurant
                         Redis (optional) ── only to sync several server processes (ADR-018)
```
A modular monolith: one deployable, clear internal modules. Simple to run and reason about; modules can be split out later if one needs independent scaling.

## Request paths
- **Guest**: the QR token is resolved to (restaurant, table) on the server with `systemDb` (the only point before a tenant is known). Every later guest read/write runs in `withTenant`.
- **Staff**: Better Auth session → membership lookup → `withTenant(membership.restaurantId)`. Role checks happen in the server action, close to the data.

## Architecture Decision Records

### ADR-001 — Modular monolith on Next.js (2026-12-14)
- **Context**: MVP with a guest app, a staff dashboard and an API, built by a small team.
- **Decision**: One Next.js 16 app; Server Components for reads, Server Actions for mutations, Route Handlers only for streaming or external callers.
- **Why**: One deploy, shared types end to end, no network hop between front end and back end. Next 16 caching (`use cache`, tags) covers menu reads.
- **Alternatives**: Separate NestJS/Express API (more ops and duplicated types; worth it only with a native mobile app or third-party API consumers).

### ADR-002 — Shared database, `restaurant_id` on every row (2026-12-14)
- **Context**: Netflix-style isolation; thousands of small tenants.
- **Decision**: One Postgres schema; every tenant-owned table has `restaurant_id`; composite foreign keys `(id, restaurant_id)` stop cross-tenant references.
- **Why**: Cheapest to run and migrate (one migration for all tenants); scales to many tenants; isolation is enforced by RLS (ADR-003).
- **Alternatives**: Schema-per-tenant or DB-per-tenant (strong isolation, but migrations and connections grow with the tenant count — overkill for this data size).

### ADR-003 — Postgres Row-Level Security as the isolation boundary (2026-12-14)
- **Decision**: Role `restro_app` (no BYPASSRLS) plus policy `restaurant_id = app_current_restaurant_id()` on all tenant tables. `withTenant()` opens a transaction, runs `SET LOCAL ROLE restro_app` and sets `app.restaurant_id` with `set_config(..., true)`.
- **Why**: Isolation holds even if a query forgets a `WHERE restaurant_id = …`. With no tenant set, queries fail closed (they return nothing). Transaction-local settings are safe under pgbouncer transaction pooling (Neon pooler).
- **Allowed `systemDb` (RLS bypass) uses**, and only these: Better Auth tables, QR token → restaurant resolution, new-restaurant onboarding, membership lookup for the logged-in user, invite lookup by token hash, the `request_limits` counters, seeding and migrations.
- **Audit log** is append-only for `restro_app` (SELECT/INSERT only).
- **Verified by** `tests/db/tenancy.test.ts` on real Postgres (PGlite).
- **Alternatives**: App-level filtering only (one forgotten filter leaks data); a separate login role with its own connection string (also good; we may switch to it in production for defense in depth — see knownIssues.md).

### ADR-004 — Drizzle ORM + postgres.js (2026-12-14)
- **Why**: SQL-first and typed, thin at runtime (no query engine binary), fast cold starts on serverless, first-class support for transactions and raw SQL (which RLS needs). Migrations are plain SQL files that can be reviewed.
- **Alternatives**: Prisma (heavier runtime, RLS with session variables is awkward), Kysely (good, but less schema tooling).

### ADR-005 — Money as integer minor units (2026-12-14)
Prices are stored as integer paise (`price_minor`). This avoids floating-point rounding and makes GST and payment work later exact. Orders snapshot the name, variant and unit price so later menu edits never change past bills.

### ADR-006 — Idempotent orders and deduplicated requests (2026-12-14)
- Orders carry a client-generated `idempotency_key`, unique per restaurant, so a retry or double tap returns the same order.
- A partial unique index allows only one open (not resolved) request per (table, type), so ten taps on "Call waiter" create one request.

### ADR-007 — Menu variants as a child table (2026-12-14)
- **Context**: The owner's real menu has Large/Small, Half/Full and Plain/Butter/Garlic prices.
- **Decision**: `menu_item_variants` (name, price). An item with variants requires the guest to pick one; `menu_items.price_minor` becomes the "from" price.
- **Alternatives**: A JSON column (no FK or price integrity), or a generic modifier/add-on system (more powerful; deferred to the roadmap for add-ons like "extra cheese").

### ADR-008 — Staff auth with Better Auth; our own memberships table (2026-12-14, adopted in phase 4)
- **Decision**: Better Auth handles identity (users, sessions, password/magic link). Tenancy is our own `memberships(restaurant_id, user_id, role)` table, under RLS.
- **Why**: Mature, self-hosted, data stays in our Postgres, no per-user (MAU) pricing. Owning memberships keeps the tenancy model independent of the auth library.
- **Note (2026-12-14)**: Neon also offers a managed auth service. Not adopted yet; we keep Better Auth unless you choose otherwise, because tenancy lives in our own tables either way.
- **Alternatives**: Clerk (fast to set up, but external, priced per user and shapes the tenancy model); hand-rolled auth (security risk).

### ADR-009 — Realtime delivery by shared polling (accepted 2026-12-15, superseded 2026-12-16 by ADR-018)
The board first asked the server every 4 s, because serverless hosting has no long-lived connections. It was slow with a distant database and read the database even when nothing had changed.

### ADR-018 — Live state in server memory, pushed over WebSockets (2026-12-16)
- **Context**: the owner asked for WebSockets and fewer database hits. Nearly all reads were screens asking "anything new?".
- **Decision**: one long-running Node process (`server.mjs`) serves Next.js and Socket.IO. The first viewer of a restaurant loads its live state (open visits, live orders, open calls) into memory. After that:
  1. An action writes to Postgres and commits.
  2. The service returns a small `Change`; `announce` applies it to the copy in memory.
  3. The new board goes to that restaurant's staff sockets, and each guest gets only their own visit.
- **Orders are still saved when placed, not only when delivered.** The owner suggested storing only delivered orders. An order that exists only in memory or Redis can vanish in a crash or restart, with the guest waiting and the kitchen unaware. Also, numbering, double-send protection and bills rely on the database. So each order costs one write when placed and one per step; the repeated reads are what disappear.
- **Staying correct**: every change carries the row's `updated_at` as a revision, so late or repeated messages can't undo newer ones. A change that refers to something unknown triggers a reload. So does a 10-minute safety refresh. A test compares memory with the database after every step.
- **Security**: staff sockets need a session and a membership; guest sockets need the signed visit cookie. Other origins are refused. Removing a member, changing their role and signing out disconnect them at once; the sign-in's end date is checked from memory (until 2026-12-17 the database was asked every 5 minutes, which kept it awake). Clients can only listen: every change still goes through Server Actions.
- **Backup**: if the socket is down for 3 s, the page polls every 8 s. Those requests are answered from memory too.
- **Redis is optional**: one process needs no shared memory. With several, `REDIS_URL` relays changes between them. Redis as the main store was rejected: one more service to pay for, and slower than memory.
- **Consequence for hosting**: the app needs a host that keeps a process running (Railway, Render, Fly.io or a VPS), in the same region as the database. Vercel Functions support WebSockets, but end connections at the function's time limit and share no memory, so this design doesn't fit there.
- **Alternatives**: SSE (one-way is enough, but no rooms or reconnect handling built in); Ably/Pusher/Supabase Realtime (another account and auth model); plain `ws` (we would rebuild rooms, heartbeats and reconnects).

### ADR-025 — Floor and Kitchen tabs; gold means "waiting on you" for staff (2026-12-19)
- **Context:** the owner found the one-page Live orders screen weak: calls, kitchen orders and tables stacked under rules, all in black, nothing asking for attention. They asked for a separate kitchen tab, calls and tables together, and two or three colours. Trial designs were shown first; they chose "calls beside tables" (3A), Restro green and gold for attention.
- **Decision:** two tabs over the same live board. Floor (`/dashboard/{slug}`) shows the calls rail and open tables; Kitchen (`/dashboard/{slug}/kitchen`) shows the three lanes. The header becomes a spot band with the name, sound and sign-out; service tabs carry gold counts. Staff screens keep the default bottle green. Gold, on staff screens only, means "someone is waiting on you"; on guest screens it still means "in your order".
- **How:** each tab runs its own `useLiveBoard` (overlays for its own taps); both start from `useStartBoard` and get the same pushes, so neither reads the database. The header's counts, the sound and the title count read the dashboard's newest board through `onBoard` / `lastBoard` (`shell-board.tsx`) without overlays, so after a tap they follow the server's push (well under a second).
- **Why not:** one page with stronger colour (doesn't separate kitchen and floor work); calls drawn inside each table row (3B: fewer places to look, but calls blend in); the restaurant's own colour on staff screens (the owner chose Restro green). A Kitchen page existed briefly in ADR-019 and was withdrawn with that design by ADR-021; this one keeps the original Spot-ink world.

### ADR-024 — Menu changes reach guests whose menu is open (2026-12-18)
- **Context**: a guest's menu was fixed when the page loaded. A dish could sell out while they chose, and the order was refused only when they sent it.
- **Decision**: guest phones join a `guests:{restaurant}` room on their existing socket. When the menu section changes (ADR-023), the server builds the guests' view from the copy it already re-read and sends it as a `menu` event. Not a second read: one database read per change, whoever is watching.
- **One definition**: `toGuestMenu` (visible categories with dishes) is used by the guest page and the pushes, so the two can't disagree.
- **Only when guests would notice**: each restaurant remembers the last view its guests were sent; a staff-only change sends nothing. The view is worked out once per change, not once per phone.
- **Catching up**: the phone sends a short fingerprint of the menu it shows (`menuVersion`) when it connects and in its backup request. If the server holds a different copy, it sends it. With no copy kept, nothing is read: the phone's menu came from the same data.
- **Cart**: lines are priced against the live menu, so prices and sold-out marks follow it. If a change touches the cart, the guest is told rather than having lines change unseen.
- **Cost**: each menu change sends the whole guest menu to every open guest phone of that restaurant (tens of KB each). Accepted: changes are rare compared with how often menus are viewed, and a stale menu costs a refused order.
- **Alternatives**: sending only the changed dish (smaller, but phones that missed one change drift); asking the server every so often (costly and late); leaving it (orders refused at the last step).

### ADR-023 — Tabs open from a live copy, pushed on change (2026-12-17, Menu; 2026-12-18, every other tab)
- **Context**: every tab click rendered on the server and read the database again: about five round trips in a row, 460 ms from the owner's PC, with "Loading" each time.
- **Decision** (the owner's idea): load once, then send data only when it changes.
  1. `sectionStore` keeps a restaurant's menu in server memory. Reads cost no query.
  2. After a save commits, `sectionChanged` re-reads that section once and pushes all of it to the restaurant's dashboards.
  3. `StaffLive`, above all tabs, holds the one socket and the copies. Tabs are client components that read them, so switching makes no request.
- **The whole section, not single items**: a menu is small, and screens can't drift out of step.
- **Staying correct**: one read at a time per restaurant, so a higher `seq` is always later data. On reconnect the browser says which versions it holds and gets only what differs. If sockets are blocked, the backup request carries the same versions. If a re-read fails, the copy is dropped, never served.
- **Edits**: the form sends a fingerprint of the dish it was opened with; the server compares under a row lock and refuses to overwrite a newer one until the person saves again.
- **Access**: pages no longer ask the server on every tab, so losing access must arrive by itself. Removal, role change and sign-out disconnect the socket; the screen is cleared or redrawn. Every change still checks permission in its Server Action.
- **Five sections** (2026-12-18): `menu`, `tables`, `team`, `restaurant` (the profile) and `feedback`. Each write that changes one calls `sectionChanged` after commit: table actions, invite/role/remove/accept, the profile save, and a guest's rating.
- **QR codes drawn in the browser** from the table's token and the public address (`src/lib/table-url.ts`, same `qrcode` options as the print sheet). Sending SVGs in the section would cost 2–4 KB per table on every change. The print sheet stays a server page.
- **`hasOrders` without a re-read per order**: the Delete button hides once a table has orders. `tableGotOrder` re-reads the tables only when the kept copy says that table had none, so only a table's first order costs a query.
- **The restaurant profile** comes from the sign-in check the page makes anyway (`primeRestaurant`), so it costs no query. The header name reads it, so a rename shows on every open dashboard.
- **Times are numbers** (epoch ms) in sections, because the copy travels both as JSON (socket) and in the page.
- **Who sees what**: the whole team receives every section, as the pages showed before. Invite details (role and expiry, never the link) are shown only to owners; managers receive them in the copy but the tab does not show them. Accepted because they already see the team list; a per-role section would add a second copy.
- **Live orders** (2026-12-18): the board that comes with the page is passed down like the sections (`firstBoard`); the tab starts from the newest board this dashboard has seen. The setup counts come from the menu, tables and team copies, so the old cached count query is gone.
- **Limits**: edits made directly in the database are seen after up to 10 minutes or a restart. Suspending a restaurant by hand needs a restart to end open dashboards.
- **Alternatives**: a 30-second browser cache (rejected by the owner: others' changes show late); a full single-page app (large rewrite); a better loading screen only (just as slow).

### ADR-022 — Ready for the public internet (2026-12-17)
- **Context**: first deployment. An audit of sign-in, access rules, limits, data safety and load.
- **Guard in front of everything** (`server/guard.mjs`): sets the visitor's address itself, limits floods per address (pages and sockets), caps request bodies at 256 KB and closes slow connections. In memory, because it must cost nothing under attack. The finer limits stay in Postgres (ADR-016).
- **The visitor's address** used to be the first entry of `X-Forwarded-For`, which anyone can make up, so limits could be dodged. Now only the header named in `CLIENT_IP_HEADER` counts, and the app reads the address from our own server.
- **Limits fit a restaurant**: everyone on its Wi-Fi shares one address. Starting a visit allows 120 per address, with 30 per table; orders are limited per visit and per table.
- **Sign-in** is limited per address (10 a minute) and per email (10 in 15 minutes). Someone can therefore block an email's new sign-ins for a while; devices already signed in are not affected. Common passwords are refused.
- **Team**: owner changes take a lock, so two owners can't remove each other at once. Losing ownership or access cancels the invites that person made.
- **Testing through a tunnel**: localhost counts as an accepted origin only in development, or when `APP_URL` is localhost or a `devtunnels.ms` address (`server/test-origins.mjs`). Alternative: turning the cross-site check off, which would also weaken the live site.
- **Headers**: content policy, no framing, HTTPS only, and no links passed to other sites (table and invite links hold secrets). Inline scripts stay allowed in the policy: nonces would force every page to render per request.
- **Database**: queries stop after 15 s; 20 connections; migrations run before each deploy, under a lock, without development packages.
- **Alternatives**: Cloudflare in front (good later; one more service and it changes how addresses arrive), Redis limits (another service), CAPTCHA at sign-up (add if abuse shows up).

### ADR-021 — Back to the original Spot-ink design of phase 6 (2026-12-16)
- **Context**: the owner rejected three later versions (table tiles, an Apple-like look, a menu-style floor) and asked for a complete return to the design as it stood at the end of phase 6.
- **Decision**: all screens use the phase 6 source again: one "Live orders" page with calls, three columns and open tables, text tabs, light only. The Kitchen page, dark mode, tab bar and state colours are removed.
- **Kept from later, because the owner asked for it separately**: WebSockets (ADR-018), no Past orders page, one-tap waiter calls, one rating after the table closes, and the goodbye screen that appears as soon as it does.
- **Three taps**: new → in the kitchen → ready → served. Phase 6 had four; the owner asked for "3 or 2", and three keeps the original columns. Closing a table still serves whatever is left.
- **Alternatives**: two taps (leaves the Ready column without a purpose); restoring the phase 6 code as it was (would bring back polling, four steps and feedback on every order).

### ADR-020 — Later redesigns (2026-12-16, withdrawn by ADR-021)
- An Apple-like look, then a menu-style floor with dark mode. Both were built and rejected by the owner the same day.

### ADR-019 — Staff screens by table, two-tap orders (2026-12-16; screens, Kitchen page and two-tap flow withdrawn by ADR-021, the rules for closing a table and the single rating still hold)
- **Context**: the first board listed every order in full, in four steps. With dozens of tables and dozens of dishes it became a long scroll, and four taps per order is more work than the paper or billing system it replaces.
- **Floor**: staff think in tables, so the screen is a map of tables, like the table view of billing systems they already know. Contents open on demand. Tiles never move, so people learn where to look. Solid colours mean "someone must act"; pale ones are calm.
- **Needs you**: the floor shows where, the list shows what is next. Calls come first because a person is waiting.
- **Kitchen** is its own page, because cooks need full tickets and dish totals, not tables or bills. It can stay open on its own screen.
- **Two taps**: new → in the kitchen → served. "Accepted" and "ready" told nobody anything new. The database enum keeps both and treats them as "in the kitchen", so no migration is needed and they can return.
- **Closing a table serves what was cooking**: staff who skip "Served" still end with correct records. New orders block closing, because nobody has read them.
- **One rating, after the table closes**: the visit is over, so the question fits, and it can't be asked twice. An ended visit may therefore still send feedback while its cookie is valid.
- **Alternatives**: filters on the old columns (still a list of orders); one screen for floor and kitchen (too much on both); marking orders served automatically after a time (wrong records).

### ADR-017 — Order lifecycle: one step at a time, undo, cancel is final (2026-12-15, steps changed by ADR-019)
- **Decision**: staff move an order one step forward or one step back. Cancel only before it is served, and it can't be undone. Rules are in `src/lib/orders.ts`, shared by server and buttons.
- **Why**: mis-taps on a busy counter are common, so undo beats "are you sure?" on every tap. Cancel gets the confirm instead, because the guest sees it.
- **Close table** ends all visits at the table. It locks the visit rows, as does placing an order, so the two can't interleave.
- **Every role** may handle orders. Each move is in the audit log.

### ADR-011 — Visual world: "Spot-ink label" (2026-12-15, confirmed 2026-12-16)
- **Context**: The guest UI must feel premium and trustworthy on mid-range Android, carry *the restaurant's* brand, and stay simple for first-time QR users.
- **Decision**: A two-ink printed-label world. Stock paper (#F6F5F1), key ink (#1A1916), one spot ink (the restaurant's colour), and gold only for "in your order". Double-rule frames, condensed uppercase Bricolage for names, bands and totals, and Mukta for UI. Square frames, pill controls.
- **Why**: You chose it over 9 other sketches. It makes the restaurant's name and table number the first thing seen, which builds trust that the order goes to the right table. It works without food photos (most small restaurants have none). One accent colour is all a tenant needs to supply.
- **Alternatives**: The category standard (white feed, photo cards), Linen & Steel, Indigo Block-print, Leaf & Brass, Invitation Card, Specials Board, Warm App, KOT, Boarding Pass.
- **Deviation from the sketch**: Its hard offset shadow on "Call waiter" was dropped (it reads as a costume in this world). The pill is distinguished by a double rule instead.

### ADR-012 — UI components: Radix + cva in the shadcn pattern, without the CLI (2026-12-15)
- **Decision**: Components live in `src/components/ui/`, built on `radix-ui` (accessible Dialog and RadioGroup), `class-variance-authority` (variants) and `cn()` (clsx plus tailwind-merge). Icons: lucide-react. Motion: CSS transitions, `@starting-style` and keyframes only.
- **Why**: The same ownership model as shadcn (the code is ours and editable), without the CLI writing a generic token set we'd immediately replace. CSS motion runs on the compositor, adds no JS and keeps the bundle small on low-end phones.
- **Tenant theming**: `spotVars(accent)` is pure and server-safe. `<TenantScope>` sets `--spot`, `--spot-ink` and `--spot-wash` on a wrapper. Contrast against stock is enforced at 4.5:1 by darkening toward key ink, so no restaurant can pick an unreadable colour. For gold-like brands, the "in your order" fill switches from gold to key ink, so the two never blur.
- **Alternatives**: The shadcn CLI (generic tokens and an extra config file); Motion now (about 30 KB+ with no current need; revisit for drag-to-dismiss).

### ADR-013 — Auth wiring: Better Auth over HTTP, database rate limits (2026-12-15)
- **Decision**: Sign-in and sign-up run in the browser through `/api/auth/*`. Server-side `auth.api` calls skip Better Auth's rate limiter. Limits are stored in the `rate_limit` table (5 sign-ins a minute, 5 sign-ups an hour, 100 a minute otherwise). Sessions last 30 days, refresh daily, and keep a 5-minute signed cookie cache, so most requests verify without a DB read.
- **Why**: Limits in Postgres hold across every server instance without Redis. The cookie cache cuts the per-request DB load on the staff dashboard.
- **Gate**: `src/proxy.ts` redirects requests with no session cookie (cheap, optimistic). The real check is the server-side data access layer (`src/server/session.ts`) on every page and action.
- **Alternatives**: Redis secondary storage (later, when traffic needs it); limits in memory (break under horizontal scaling).

### ADR-014 — Staff tenancy is in the URL: `/dashboard/{slug}` (2026-12-15)
- **Decision**: The restaurant handle is in the path. `requireStaff(slug)` joins membership and restaurant (a systemDb membership lookup, ADR-003) and returns 404 for both "no such restaurant" and "not a member", so handles can't be probed. Server Actions receive the slug, then re-check membership and role. Data access then uses `withTenant(restaurant.id)`.
- **Why**: Exact links, several restaurants open in separate tabs, and no hidden "active restaurant" cookie to drift.
- **Slugs are permanent**: they are printed in every QR code. Changing one later needs a redirect table, which is not built.
- **Alternatives**: An active-restaurant cookie (invisible state that breaks with multiple tabs); subdomains (DNS and TLS work per tenant).

### ADR-015 — Thin actions, tested services; invites as links (2026-12-15)
- **Pattern**: `src/server/actions/*` handle auth, Zod validation, cache tags and redirects. `src/server/services/*` hold the DB logic, take a `db` parameter, and run inside `runInTenant`. Services are tested on PGlite with real RLS, including another restaurant's ids.
- **Invites**: single-use links, valid 7 days, storing only a SHA-256 hash. Acceptance locks the row, so the same link can't be used twice at once. Links are shared by WhatsApp or SMS, which fits Indian restaurants and needs no email provider.
- **QR sheet**: server-rendered SVG QR codes (`qrcode`, error correction M) on an A4 print page. "Save as PDF" replaces a PDF library.

### ADR-016 — Guest flow: cached reads, server pricing, DB rate limits, polling (2026-12-15)
- **Cookie** `restro_guest` holds {session, restaurant, table, expiry}, HMAC-signed with a key derived from `BETTER_AUTH_SECRET`. It is httpOnly, SameSite=Lax, valid 6 h. Every action also re-checks it against the QR token in the URL, so a rotated QR or a moved cookie stops working at once.
- **Caching**: `tableByToken` and `guestMenu` use `'use cache'` with tags `tables:/restaurant:/menu:{id}`. Staff actions call `updateTag`, so changes show instantly. A guest page view is then one tenant transaction (session + orders + open call + feedback).
- **Orders**: Zod validates shape only. Prices, availability and size membership come from the DB inside the tenant transaction. Numbers come from `restaurants.order_counter` (row lock). Inserts are idempotent on `(restaurant_id, idempotency_key)`. The client keeps the key across retries and resets it when the cart changes.
- **Rate limits**: `request_limits` fixed-window counters, one upsert per hit, shared across instances. Per IP for starting a visit; per visit for orders, calls and feedback.
- **Status**: pushed over a socket for the whole visit (ADR-018), so the phone also hears when the table is closed. `GET /api/guest/state` is the backup.
- **Alternatives**: guest accounts or OTP (friction at the table); client-sent prices (tampering); Redis limiter (another service for MVP scale).

### ADR-010 — Guest identity is a signed visit cookie, not an account (accepted 2026-12-15)
A guest session row is created when the guest enters their name; its id goes into an httpOnly, signed, table-scoped cookie. No PII beyond a first name. The cookie expires after the visit (about 6 hours).
