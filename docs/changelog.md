# Changelog

Newest first. Each entry: what changed and why.

## 2026-12-19 — Dashboard: Floor and Kitchen tabs, colour for what needs attention
- **Live orders is split in two.** **Floor** (the home tab) holds waiter calls and open tables: calls in a framed rail with a gold head on the left, open tables as rows on the right, each showing where its orders are (new, cooking, ready, served) and its running total. **Kitchen** (new tab, `/dashboard/{slug}/kitchen`) holds the order lanes: New, In the kitchen, Ready. The owner chose this from trial designs (option 3A).
- **Colour, three inks only:** the restaurant name sits on a bottle-green band at the top (the label's double rule), lane heads are bands, and gold now means "someone is waiting on you": the counts on the Floor and Kitchen tabs, a calling table, the Calls head, a ticket nobody has accepted. An order not ready after 10 minutes shows its age in red.
- **A count strip** on top of each service tab: tables, guests, calls and running total on Floor; new, cooking, ready and the oldest order's age on Kitchen.
- **Sound moved to the header**, so new orders and calls ring on every tab, not only on Live orders. "Turn on sound" is gold while it's off. The waiting count in the browser tab's title now shows on every tab too.
- **Phones:** the kitchen lanes become a New / Cooking / Ready switch; Floor stacks calls over tables; the strip is two by two; the tabs fade out at the right edge.
- Nav order: Floor, Kitchen | Menu, Tables, Team, Feedback, Settings. Guest screens are unchanged. No new server work: both tabs open from the same live copy as before.

## 2026-12-18 — Order sound keeps working after switching tabs
- **Fixed:** with sound on, leaving Live orders and coming back showed "Cannot close a closed AudioContext" in the Next.js error overlay. Next keeps a left page hidden and cleans up its effects, which closed the sound engine; the closed engine was kept and closed again the next time. Worse, after coming back the chime played on that closed engine, so new orders could ring silently while the button said on.
- `use-alerts.ts` now forgets the engine when it closes it and makes a new one the next time it plays (the earlier tap still counts, so browsers allow it).

## 2026-12-18 — Guests see menu changes while the menu is open
- **A guest's open menu now updates by itself** when staff mark a dish sold out or back, hide or show a category, or change a dish (about 1 s from the PC). Before, it changed only on reload, and an order with a sold-out dish was refused.
- If the change touches the guest's cart (a dish sold out, gone or repriced), the bar above the cart says "The menu just changed. Please check your order." Sending stays blocked while a sold-out dish is in it, as before.
- A phone that was asleep or offline gets the newest menu when it reconnects. No database query: the guest menu is built from the copy the dashboards already hold.
- Changes guests can't see (in a hidden category) send them nothing.
- The guest page and the pushes now build the guest menu in one shared place (`src/lib/guest-menu.ts`).
- Looked into: the Team tab's "request" on its first click is the drop-down's arrow icon, an image written into the page's styles. The browser draws it locally; nothing goes to the server.

## 2026-12-18 — Live orders opens at once too
- **Live orders**: opens in about 5–11 ms instead of about 310 ms, with no server request. An order placed while staff are on another tab is already there when they come back. Every tab now opens from the live copy (ADR-023).
- The setup checklist and its "steps left" reminder count dishes, tables and people from the tabs' live copies instead of asking the database. The Setup page opens the same way.
- Fixed (found while testing, never released): the first copy of each tab was kept without its name, so connecting sent all tabs' data a second time.

## 2026-12-18 — Tables, Team, Settings and Feedback open at once too
- **All tabs except Live orders** now open in about 5–20 ms, with no server request (production build, database 90 ms away). Before: about 500 ms and "Loading" each time. They read the same live copy as Menu (ADR-023).
- **Tables**: pausing, renaming, a new QR, adding and deleting a table show on every open dashboard by themselves. QR codes are drawn in the browser, so a change sends only the table list, not the pictures. A table's first order hides its Delete button at once.
- **Team**: new and cancelled invites, role changes and removals show on every owner's screen; someone who accepts an invite appears straight away.
- **Settings**: two people editing the details get the same protection as dishes: a warning, typing kept, and no silent overwrite. A new name also updates the header on every open dashboard.
- **Feedback**: a guest's rating appears without reloading.
- The four tabs show their outline instead of "Loading…" while the first copy arrives.
- No extra database work while nobody changes anything: a copy is re-read only when a page opens and it is more than 10 minutes old.

## 2026-12-17 — The Menu tab opens at once
- **Menu**: opens in about 12 ms instead of about 530 ms, without asking the server (production build, database 90 ms away). Every open dashboard holds a live copy that the server replaces when someone saves (ADR-023). Adding and editing a dish open the same way.
- Moving, hiding and switching dishes show at once; if saving fails, the screen goes back and says so.
- **Two people on one dish**: the editor is warned, typing is kept, and a save no longer silently overwrites the other person's change.
- One live connection for the whole dashboard instead of one per visit to Live orders.
- **Open screens no longer ask the database every 5 minutes** whether the person still has access. Removal, a new role and signing out now end the connection at once; only the sign-in's end date is checked, from memory. The database can sleep in quiet times.
- Fixed: deleting a dish from its edit page did nothing (a form inside a form).
- Fixed: after a role change, that person's open screens kept the old buttons.
- The first load shows the page's outline instead of "Loading…" (dashboard frame and Menu; other tabs follow).
- Removed the default Next.js `favicon.ico`.

## 2026-12-17 — Testing on a phone through a tunnel
- Fixed: "Invalid Server Actions request" on every button when the site was opened through VS Code's port forwarding. The tunnel reports its own address as the site but rewrites the browser's `Origin` to localhost, so the cross-site check refused the request. While testing, localhost is now an accepted origin for actions, sign-in and sockets (`server/test-origins.mjs`). On a real domain nothing changes.
- `private/` is ignored by git.
- Checked: a guest visit, all staff pages and deleting a table through a simulated tunnel. Not checked: the real tunnel.

## 2026-12-17 — Ready for deployment
### Security
- **Next.js 16.5.3**: includes the security fixes released on 15 December.
- Flood limits, body size cap and slow-connection timeouts in front of the app (ADR-022).
- Limits no longer trust an address the visitor can make up. Sign-in is also limited per email. Common passwords are refused.
- Fixed: a crafted sign-in link could send someone to another site afterwards.
- Fixed: two owners removing each other at the same moment could leave a restaurant with none.
- Fixed: invites stayed valid after the owner who made them lost access.
- Security headers on every page. Unused endpoints (image resizing, profile update) are off.
- The server refuses to start with a missing or unsafe setting.
### Fixed
- Guests could pick 50 of a dish, but the server accepts 20, so the order failed. The stepper now stops at 20.
- A full restaurant on one Wi-Fi could hit the limit for new guests (12 in 10 minutes). Now 120, and 30 per table.
- After a table closed, the guest's phone asked the server once more for nothing.
### Added
- Pages for "not found" and for errors, `robots.txt`, limits on menu size, daily clean-up of expired counters and sign-ins.
- `docs/Deployment.md` and a real README. `npm run db:migrate` works on the server without development packages.
- Clean shutdown on deploys: requests in progress finish, then screens reconnect to the new version.
### Changed
- 20 database connections instead of 5, and one round trip fewer per guest page.
- The sample menu moved out of the public folder and is no longer in the repository. Default Next.js images and unused code removed.
### Checked
- 100 tests and a production build. Against the running production server: forged cookies, other restaurants' data, foreign origins, password guessing, a flood and an oversized body were all refused; 400 phones opened the menu and connected with no failures; a guest visit and all staff pages worked in a real browser. Not checked: the real host, real phones.

## 2026-12-16 — First upload to GitHub
### Changed
- The project is in git as "MVP". AI tool files and local notes are ignored and stay on the owner's computer.

## 2026-12-16 — Back to the original Spot-ink design
### Changed
- **Every screen is back to the design at the end of phase 6**, at the owner's request (ADR-021). Staff have one "Live orders" page again: waiter calls, three columns (New, In the kitchen, Ready) and open tables.
- **Orders take three taps**: Accept, Mark ready, Mark served. Closing the table serves the rest.
- Guests see "Ready" as a step in their order status again.
### Kept
- Live updates, one-tap waiter calls, one rating after the table closes, the instant goodbye screen, and no Past orders page.
### Removed
- The Floor and Kitchen pages, dark mode, the phone tab bar, and the Apple-like look tried earlier the same day.
### Fixed
- Dropdowns had no arrow. The last menu category is now marked at the end of the menu. The delete button on menu categories was invisible.
### Checked
- 74 tests and a production build. In a headless browser with 40 tables: a guest visit from name to goodbye, waiter call, accept, undo, ready, served, close table, and every staff page at 360 and 1280 px. Not checked on a real phone.

## 2026-12-16 — Staff screens for a full house, two-tap orders, feedback at goodbye
### Changed
- **Floor** replaces the order columns: one colour-coded tile per table (calling, new order, in kitchen, seated, free), always in the same place. Tap a table for its orders, total and "Close table" (ADR-019).
- **"Needs you"** list beside it: waiter calls first, then new orders grouped by table, longest wait on top, one tap each.
- **Orders take two taps instead of four**: Accept, then Served. "Served" is optional, because closing the table does it. One tap accepts all of a table's new orders.
- **Waiter calls take one tap** ("On my way") instead of two.
- **Closing a table** marks orders in the kitchen as served. It is refused only while an order is new, so nothing unseen is lost.
- **Guests**: closing the table switches their phone to a goodbye screen at once, with one rating and what they had. Feedback is no longer asked on every order.
- "Waiter is on the way" now shows only after staff answer. Before that it says "Waiter called".
- The staff header uses the restaurant's own colour; sections have icons; sign out stays in reach.
### Added
- **Kitchen** page: full tickets, oldest first, red time after 20 minutes, and a "To make" total per dish.
### Removed
- Past orders page. The orders are still saved; the page can return when needed.
### Fixed
- The guest had to refresh after the table was closed: their phone only listened while an order was in progress. It now listens for the whole visit.
- The guest's order sheet showed the default green instead of the restaurant's colour.
### Checked
- 74 tests. In Chrome (production build) with 40 tables, 42 orders of up to 14 dishes and 4 calls at once, on desktop, tablet and phone widths. Staff taps show in about 20 ms; a closed table reached the guest's phone in 1.3 s; a new order reached the floor in 1.7 s.

## 2026-12-16 — Instant updates over WebSockets, far fewer database reads
### Added
- **WebSocket updates** (Socket.IO) for the staff board and the guest's order status. Changes are pushed as soon as they are saved (ADR-018).
- **Live orders are kept in server memory.** Each restaurant's board is read from the database once, then updated by our own writes. Watching the board or an order status no longer queries the database.
- **`npm run db:move`**: copies everything to a new database (e.g. Singapore), checks every row count, then switches `.env.local`. The old database is only read.
- Optional Redis (`REDIS_URL`) to keep several servers in step. Not needed with one server, and not yet tested against a real Redis.
### Changed
- `npm run dev` and `npm start` now run our own server (`server.mjs`): Next.js and the sockets on one port.
- The old polling addresses stay as a backup, used only while the socket is down.
- Queries are prepared, which saves one database round trip each (about 275 ms from India to us-east-1). Placing an order also reads everything in one trip.
- Removing a team member closes their open boards at once.
### Fixed
- After a server restart, open pages could hang on a button press: Next.js left early hot-reload sockets unanswered, and the browser queued ours behind them.
### Removed
- Three empty `zz-check-*` test restaurants.
### Measured (production build on the dev machine in India, database still in us-east-1)
- Staff tap → guest's phone: 1.7 s. Send order → staff board: 2.9 s. No backup polls. What remains is saving to the distant database.
- 73 tests pass. Clicked through in Chrome with staff and guest side by side, including two server restarts.

## 2026-12-15 — Phase 6: the live staff dashboard
You reported that orders and waiter calls didn't show on the dashboard. Cause: they were saved correctly, but no staff screen read them yet. This phase builds it.
### Added
- **Live orders** (`/dashboard/{restaurant}`, now the first page staff see): waiter calls on top, then New → In the kitchen → Ready. Each ticket shows table, guest, items, sizes, kitchen note and waiting time. Updates by itself (checks 4 s after each reply, ADR-009).
- **One tap per step** (Accept → Start preparing → Mark ready → Mark served), shown at once, with **Undo** and a two-step Cancel. If a colleague already moved the order, you are told and nothing is overwritten. The guest's screen follows.
- **Waiter calls**: "On my way", then "Done" (the guest can then call again).
- **Open tables**: who is seated, number of orders and running total. "Close table" ends the visit so phones that left can't order; refused while an order is in progress.
- **Sound** for new orders and calls, repeated every 30 s until picked up. It keeps the screen awake while on. The waiting count shows in the tab title.
- **Past orders** and **Feedback** pages. The setup checklist moved to `/setup`, linked until it's complete; it is still the first page until there is a menu and a table.
- A clear banner when the board loses its connection or the person loses access.
- 8 new tests (69 total). Clicked through in Chrome with a guest order placed from a second tab. Migration 0006 (two indexes).
### Fixed
- Deleting a table that already has orders would have crashed. The delete button is now hidden for such tables (pause them instead), so old bills stay correct.
- An order sent at the same moment as "Close table" can't slip through: both lock the visit.

## 2026-12-15 — Phase 5: the guest flow
### Added
- **QR page** `/r/{restaurant}/t/{table code}`: name → menu → order → live status → call waiter → feedback. Everything on it is the restaurant's own: name, area, colour, menu and table.
- **Name screen**: no sign-up. The visit is a signed, httpOnly cookie, valid 6 hours (ADR-010, now accepted).
- **Menu**: category chips follow your scroll, sizes, sold-out items, diet marks. The cart survives a reload or a locked phone (sessionStorage).
- **Ordering**: prices are worked out on the server. Sold-out, hidden or foreign items are refused with a clear message, and the order is numbered per restaurant. Sending is idempotent: a retry after a bad connection can't double-order. Kitchen note is optional.
- **Live status**: the order sheet shows Sent → Accepted → Preparing → Ready → Served. Polls every 8 s only while something is in progress and the screen is on (realtime decided in phase 6).
- **Call waiter**: one open call per table; repeat taps join it.
- **Feedback**: 1–5 stars + optional comment, once per visit.
- **Rate limits** on every guest action (`request_limits` table, migration 0005).
- **Caching**: the QR lookup and the menu are cached and refreshed the moment staff change them. A repeat page view's lookup dropped from 0.65 s to 0.05 s.
- 61 tests (was 52), including forged cookies, another restaurant's items, paused tables and replayed orders. Click-through verified in Chrome: name → add → send → call → reload.
### Fixed
- The rate limiter's timestamps broke on the live Postgres driver (PGlite accepted them). Caught by the browser test.
### Found
- **Why the app feels slow**: from your machine each database round trip to Neon (US East) takes about 280 ms, and a page makes 5–10. See knownIssues.

## 2026-12-15 — Phase 4: accounts, restaurants, menu, tables, team
You approved the design system (design tweaks are parked for the Polishing phase). Phase 4 is built.
### Added
- **Sign-up / sign-in** (`/sign-up`, `/sign-in`) with email + password (Better Auth, sessions in our DB). Rate-limited: 5 sign-in tries a minute, 5 sign-ups an hour, enforced in the database so it holds across servers. ADR-013.
- **Create your restaurant** (`/onboarding`): name, web address, area, phone, address and brand colour, with a live preview of what guests will see.
- **Staff area** at `/dashboard/{restaurant}`, with Overview (setup checklist), Menu, Tables, Team and Settings. The address names the restaurant; every request checks membership. An account can own or work at up to 10 restaurants (switcher). ADR-014.
- **Menu editor**: categories (add, rename, reorder, hide, delete), items (veg/non-veg/egg/vegan, description, single price or 2–6 sizes with quick-fill Large/Small and Half/Full, sold-out switch, reorder, delete).
- **Tables and QR codes**: add many at once (T9, T10…), rename, seats, pause, new QR (the old sticker stops working), delete, and a print sheet (6 per A4 page) in the restaurant's own name and colour. Use "Save as PDF" to get a PDF.
- **Team**: single-use invite links (7 days) to share on WhatsApp, roles (owner / manager / staff), role changes and removal, with last-owner protection. ADR-015.
- Every change is written to the audit log.
- **Migrations** 0002 (restaurant profile columns, rate-limit table), 0003 (invitations), 0004 (invitations RLS), applied to Neon.
- 52 tests (was 24), including cross-restaurant tampering on every new service.
### Multi-tenant, as asked
Names, areas, colours, menus, tables and teams all come from each restaurant's own row and RLS scope. A test proves two restaurants see only their own names. The only fixed sample data is on the dev-only `/design` page.
### Decided against (for now)
- Email verification and password reset need an email provider, so they're deferred.
- Menu photo upload needs a storage account, so it's deferred.
- A PDF library: the browser's "Save as PDF" covers the QR sheet.

## 2026-12-15 — Design system: "Spot-ink label" chosen and built
### Added
- **Direction**: You chose *Spot-ink label*. The guest menu reads as a printed label in two inks: rules, bands and type carry the structure, not rounded photo cards. ADR-011.
- **Tokens** (`src/app/globals.css`): inks (stock, key, spot, gold, tone-1…4), food-mark colours, easing curves, sheet animations, plus the `font-display-tight`, `rule-double`, `scrollbar-none` and safe-area utilities.
- **Fonts** (`layout.tsx`, self-hosted by next/font): Bricolage Grotesque (condensed display) and Mukta (UI; it has a Devanagari cut for later Hindi).
- **Per-restaurant accent** (`src/lib/theme/accent.ts` and `<TenantScope>`): a restaurant's colour becomes the spot ink. A colour too light for white text is darkened in the same hue until it reaches 4.5:1. ADR-012.
- **Base components** in `src/components/ui/`: Button, LabelFrame, Masthead, Band, Chip/ChipRail, DietMark, Price, VariantPicker, QtyStepper, MenuItemRow, BottomDock/CartBar/CallWaiterButton, TextField, Sheet, StatusTrack, PoweredBy, TenantScope.
- **`formatPaise()`** (`src/lib/money.ts`): the one place paise become ₹ text (en-IN grouping, e.g. ₹1,23,450.50).
- **`/design` review page** (dev only; returns 404 in production): an interactive 390 px guest preview built from the real components, plus specimens.
- **Mobile-native baseline**: viewport-fit=cover, safe-area padding, no tap flash, 16 px+ inputs (no iOS zoom), `touch-action: manipulation`, hover only on hover-capable devices, `dvh` units, reduced-motion support.
- **Gold guard**: when a restaurant's colour is gold-like (hue within 20° of gold), "in your order" prints in key ink with an inner rule, so brand and order state never look alike.
- **OrderLine**: the order sheet's lines are editable (stepper; 0 removes the line), plus an empty state.
- **Button `loading`** state (spinner, ignores taps; distinct from disabled). Distinct egg and vegan food-mark shapes, with veg and non-veg kept FSSAI-exact.
- `typographic()` (`src/lib/text.ts`): curls apostrophes in restaurant names (Daxi’s).
- `DESIGN.md` + `.impeccable/design.json`: the design system recorded from the shipped code.
- 13 unit tests (accent contrast, gold guard, money, typography). The suite is now 24 tests.
- **Independent design review**: two fix rounds (dock floor, category overflow cue, gold-only rule, food marks, loading state, editable order, masthead size, copy), then a "ship" verdict.
### Changed
- The root page and layout replace the create-next-app boilerplate (Geist fonts removed).
- Dependencies: radix-ui, class-variance-authority, clsx, tailwind-merge, lucide-react (see TechStack).
### Decided against (for now)
- The shadcn CLI and Motion. We use the same pattern, Radix plus cva and copied components, without the CLI's generic token file. CSS transitions cover every motion we have so far. Motion arrives if a drag-to-dismiss sheet needs it.

## 2026-12-14 — Design system phase started
### Added
- `PRODUCT.md`: product truth for the design skills (users, scene, principles, accessibility). Your answers: guests see the **restaurant's brand first** ("Powered by Restro"); "Restro" is a **working name**; Daxi's Restro (Korba) is the **pilot**; **English only** at launch, i18n-ready.
- `.impeccable/`: the design skill's working folder. A visual-direction decision page with 4 phone sketches of the guest menu, using the pilot's real menu.
### Pending
- You choose a visual direction, then we build the tokens and base components.

## 2026-12-14 — Neon connected
### Added
- Migrations `0000_init` and `0001_rls` applied to Neon (Postgres 18.7, aws us-east-1).
- Demo Bistro seeded on Neon.
- `npm run db:check`: a live smoke test over the pooled URL (connectivity, isolation, fail-closed, no leak on pooled connections). All 6 checks pass.
- `GET /api/health`: database readiness probe; verified against the production build.
- `scripts/db-url.ts`: tooling derives Neon's direct (non-pooler) URL from `DATABASE_URL` when `DATABASE_URL_DIRECT` is unset.
### Changed
- `runInTenant` sets the role and the tenant in one statement (`set_config('role', …, true)`), saving a round trip per tenant transaction.
- Scripts use an `async main()` (tsx loads `.ts` as CommonJS, which has no top-level await).
### Not done (needs your decision)
- I didn't run Neon's suggested `neon init/deploy` (it provisions Neon Auth and Realtime and rewrites `.env.local`). See ADR-008 and ADR-009.

## 2026-12-14 — Foundation (phases 1–3)
### Added
- Documentation set in `docs/` and `CLAUDE.md` with the owner's working rules.
- Database schema (16 tables) in `src/db/schema/`: Better Auth identity, restaurants, memberships, dining tables, audit logs, menu categories, items, variants, guest sessions, orders, order items, service requests, feedback.
- Tenant isolation with Postgres Row-Level Security (`drizzle/0001_rls.sql`) and the `withTenant()` wrapper — ADR-002 and ADR-003.
- Composite tenant foreign keys, money as integer paise, idempotent orders, deduplicated waiter calls — ADR-005 and ADR-006.
- Menu item variants (Large/Small, Half/Full), driven by the owner's sample menu — ADR-007.
- Env validation (`src/lib/env.ts`), `.env.example`, demo seed script, npm scripts.
- Test suite on PGlite: 11 tests covering isolation, fail-closed behavior, no context leak, append-only audit, cross-tenant FK rejection, request dedupe and variants.
### Changed
- `@types/node` 20 → 24, to match the Node 24 runtime and resolve a vitest peer conflict.
- `.gitignore` now allows `.env.example`.
- `vitest.config` uses the `.mts` extension (ESM).
