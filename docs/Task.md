# Tasks

## Phase 1 — Docs and rules ✅ (2026-12-14)
- [x] CLAUDE.md with working rules; docs set created

## Phase 2 — Tooling ✅ (2026-12-14)
- [x] Read the Next 16 docs (auth with cache components, proxy, server actions)
- [x] Drizzle, postgres.js, zod, better-auth, server-only, vitest, pglite, tsx installed
- [x] Env validation, `.env.example`, npm scripts (db:*, test, typecheck)
- [ ] shadcn/ui + Motion + lucide → moved to the design-system phase (installed alongside the tokens)
- [ ] Better Auth wiring → moved to phase 4

## Phase 3 — Schema and RLS ✅ (2026-12-14)
- [x] 16 tables, enums, composite tenant FKs, indexes, checks
- [x] RLS migration + `withTenant`
- [x] Menu variants (from the sample menu)
- [x] Demo seed + 11 tests on real Postgres (isolation, fail-closed, no leak, append-only audit, integrity, dedupe)
- [x] Migrations applied and demo seeded on Neon; `db:check` 6/6 live; `/api/health` verified (2026-12-14)

## Phase 3.5 — Design system (awaiting your approval)
- [x] PRODUCT.md captured (brand-first = restaurant, working name, pilot, English-only)
- [x] Owner picked the visual direction: **Spot-ink label** (2026-12-15)
- [x] Direction contract in `.impeccable/surfaces/src-app-guest.md`
- [x] Tokens (inks, type, motion, utilities) + fonts + mobile-native baseline
- [x] Per-restaurant accent with automatic contrast correction + tests
- [x] Base components (Radix + cva, shadcn pattern) in `src/components/ui/`
- [x] `/design` review page (dev only; removed 2026-12-16)
- [x] Finish review: 2 fix rounds → "ship"; DESIGN.md + `.impeccable/design.json` written
- [x] Owner approval (given 2026-12-15; look confirmed 2026-12-16)
- [ ] Real-phone check (tap feel, safe areas, keyboard) — can't be verified on desktop
- [x] Staff version: the phase 6 design, restored on request (2026-12-16)

## Phase 4 — Owner onboarding ✅ (2026-12-15)
- [x] Better Auth (email + password), `/api/auth/[...all]`, DB-backed rate limits, proxy gate
- [x] Signup → create restaurant + owner membership (transactional, slug rules, 10 per account)
- [x] Staff layout at `/dashboard/[slug]`, restaurant switcher, setup checklist
- [x] Restaurant settings (name, area, phone, address, brand colour) with live guest preview
- [x] Menu CRUD (categories, items, sizes, diet, sold out, reorder)
- [x] Tables CRUD, printable QR sheet (Save as PDF), QR rotation
- [x] Staff invitations (links) and roles, last-owner protection
- [ ] Menu photos (needs a storage choice: Cloudflare R2 / UploadThing)
- [ ] Email verification + password reset (needs an email provider, e.g. Resend)
- [ ] Bulk menu import (paste/Markdown), so Daxi's 38 categories needn't be typed in
- [ ] Click-through of every form on a real phone and desktop (forms are covered by service tests and page renders, not browser automation)

## Polishing phase (after the app is complete)
- [ ] Your design changes (parked by request)
- [x] Staff area: later redesigns withdrawn, phase 6 design restored (2026-12-16)

## Phase 5 — Guest flow ✅ (2026-12-15)
- [x] QR resolution (cached), name entry, signed guest cookie (ADR-010)
- [x] Menu (cached per restaurant, tagged), cart in sessionStorage, sizes
- [x] Place order (idempotent, server-priced), confirmation + live status
- [x] Call waiter (deduplicated), feedback (once per visit)
- [x] Rate limits on guest actions (ADR-016)
- [ ] Real-phone test (Android Chrome + iOS Safari) over LAN or a preview deploy
- [ ] Guest page tab title with the restaurant name (generateMetadata under Cache Components)
- [ ] Veg-only filter and item search (useful on long menus like Daxi's)

## Performance (do before launch)
- [x] Script to move the database (`npm run db:move`), tested on two local databases
- [x] Database moved to Neon Singapore (owner, 2026-12-16)
- [ ] Delete the old us-east-1 Neon project when the new one has proved itself
- [ ] Host the app in Singapore on a long-running Node host (ADR-018)
- [x] Prepared queries, and fewer round trips when placing an order
- [ ] Fewer round trips per tenant transaction (begin + set_config in one step)

## Phase 6 — Staff live dashboard ✅ (2026-12-15)
- [x] Realtime: WebSockets with live state in memory (ADR-018, replaced the polling of ADR-009)
- [x] Live board: orders by stage, status steps with undo, cancel, conflict check
- [x] Waiter calls (on my way / done), sound alerts, tab-title count, screen wake lock
- [x] Open tables with running total, close table
- [x] Feedback page, setup checklist on its own page
- [ ] Try it in a real service: phone + counter tablet, sound volume
- [x] Feedback asked once, after the table is closed
- [x] Removed three leftover `zz-check-*` test restaurants
- [ ] Check in a browser that removing a member closes their open board
- [ ] Test the Redis relay against a real Redis (only before running a second server)

## Staff screens, second version (2026-12-16, screens withdrawn: ADR-021)
- [x] Floor by table, "Needs you" list, kitchen page with dish totals
- [x] Two-tap orders, one-tap calls, closing a table completes it
- [x] Goodbye screen on the guest's phone, pushed when the table closes
- [x] Past orders page removed for now
- [x] Owner review: rejected the look, so it was redesigned (below)

## Redesign ✅ (2026-12-16)
- [x] Three mockups shown, owner rejected them and gave a brief
- [x] New tokens, font, light and dark, shared parts
- [x] Guest screens, floor, kitchen, navigation, all other staff pages, sign-in, QR sheet
- [x] DESIGN.md rewritten
- [ ] **Owner review of the new look**
- [ ] Try it on a real phone and a counter tablet

## Phase 7 — Hardening and launch
- [x] Security and load review before launch (ADR-022, 2026-12-17)
- [x] Flood, sign-in and guest limits (Postgres and memory; Upstash not needed)
- [x] Deployment guide, production migrations, clean shutdown
- [x] Buttons work through a VS Code tunnel (2026-12-17)
- [ ] Deploy to Railway, Singapore, and go through the checks in `docs/Deployment.md`
- [ ] Separate development database (its own Neon project), so testing never touches live orders
- [x] Stop asking the database every 5 minutes from open screens (ADR-023)
- [x] Menu tab from a live copy: opens at once, updates when someone saves
- [x] Tables, Team, Settings and Feedback the same way (2026-12-18)
- [x] Live orders: open from the live copy too (2026-12-18)
- [x] Push menu changes to guests whose menu is already open (2026-12-18)
- [x] Fix: order sound silent / "Cannot close a closed AudioContext" after switching tabs (2026-12-18)
- [x] Dashboard layout: Floor (calls + tables) and Kitchen tabs, spot masthead, gold for "waiting on you", sound in the header (2026-12-19)
- [ ] Password reset by email (before inviting more restaurants)
- [ ] Privacy notice for guests (names and visits are stored)
- [ ] PWA, i18n readiness, audit log writes, legal pages
- [ ] Sentry, k6 load test (including many open sockets), deploy app + database in Singapore

## Discovered
- [ ] Menu import from a document like `docs/samples/SampleMenu.md` (owner onboarding speed-up)
- [ ] Item add-ons/modifiers (extra cheese) — roadmap

## Repository
- [x] Code on GitHub, commit "MVP" (2026-12-16)
- [x] Replace the default README with one for this project
