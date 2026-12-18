# API

How clients talk to the server. Mutations are **Server Actions** unless a Route Handler is needed (streaming, webhooks, external callers). Every entry point: authenticate → authorize → validate (Zod) → `withTenant` → narrow response.

## Every request
Before any page runs, `server/guard.mjs` may answer 429 (about 400 requests at once, then 15 a second, per address; `/_next/static` is free) or 413 (body over 256 KB). See ADR-022.

## Live
### `GET /api/health`
Deploy check. Runs `select 1`, at most once every 5 seconds however many ask. Point uptime monitors at `/` instead.
- 200 `{ "ok": true, "db": "up", "latencyMs": 284 }`
- 503 `{ "ok": false, "db": "down" }`
No auth; exposes no data.

### Auth — `/api/auth/*` (Better Auth)
`POST /api/auth/sign-up/email` `{ name, email, password }`, `POST /api/auth/sign-in/email` `{ email, password }`, `POST /api/auth/sign-out`, `GET /api/auth/get-session`. Called from the browser (`src/lib/auth-client.ts`) so rate limits apply: per address, sign-in 10 a minute, sign-up 10 an hour, others 100 a minute; per email, sign-in 10 in 15 minutes; 429 when exceeded. Common passwords give 400 `PASSWORD_TOO_COMMON`. `/update-user` is off. The session cookie is httpOnly, valid 30 days, with a 5-minute signed cache.

### Pages (staff)
`/sign-in`, `/sign-up` (`?next=` accepts same-site paths only), `/onboarding`, `/dashboard` (chooser or redirect), `/dashboard/{slug}` (+ `/menu`, `/menu/items/new?category=`, `/menu/items/{id}`, `/tables`, `/tables/print`, `/team`, `/settings`), and `/invite/{token}` (public). Non-members get 404.

### Server Actions (staff)
Each one re-checks the session, membership and role (`authorize(slug, action)`), validates with Zod, writes inside `withTenant`, adds an audit entry, and refreshes the page and cache tags (`restaurant:`, `menu:`, `tables:` + id). Form actions return `{ ok?, message?, errors?: {field: message}, values? }`.
- Restaurant (`actions/restaurant.ts`): `createRestaurant` (signed-in user), `updateRestaurant` (owner/manager; sends `seen`, the fingerprint of the details the form opened with: if someone changed them since, nothing is saved, and the reply carries the new `seen` so the next save goes through).
- Menu (`actions/menu.ts`, owner/manager): `createCategoryAction`, `renameCategoryAction`, `setCategoryVisibleAction`, `moveCategoryAction`, `deleteCategoryAction`, `saveItemAction` (create/update; `seen` is the fingerprint of the dish as opened: if it has changed since, nothing is saved and `values.seen` returns the current one; sizes as parallel `variantName/variantPrice/variantId` fields; prices in rupees → paise), `setItemAvailableAction`, `moveItemAction`, `deleteItemAction`.
- Tables (`actions/tables.ts`, owner/manager): `addTablesAction` (count 1–50, prefix), `updateTableAction` (label, seats), `setTableActiveAction`, `rotateTableTokenAction`, `deleteTableAction`.
- Team (`actions/team.ts`): `createInviteAction` (owner; returns the link once), `revokeInviteAction`, `changeRoleAction`, `removeMemberAction` (owner; never self, never the last owner), `acceptInviteAction` (any signed-in user with a valid link).
- `signOut`.

Planned contracts are below; each is finalized and documented here when it is built.

### Guest (phase 5, live)
- **Page** `/r/{slug}/t/{token}`: unknown or mismatched token → "QR isn't working"; paused table or suspended restaurant → "not taking orders"; no valid cookie for this table → name screen; otherwise the menu.
- **Cookie** `restro_guest`: signed `{s: session, r: restaurant, t: table, e: expiry}`, httpOnly, SameSite=Lax, Secure in prod, 6 h (ADR-016).
- **Actions** (`actions/guest.ts`, all bound to slug + token, all rate-limited):
  - `startVisitAction(fd: name)` → sets the cookie and redirects (120 per 10 min per address, 30 per table).
  - `placeOrderAction({ lines: [{ itemId, variantId?, qty 1–20 }] ≤30, note? ≤200, idempotencyKey })` → `{ ok: true, order }` or `{ ok: false, message, unavailable?, ended? }`. Same key → same order (12 per 10 min per visit, 40 per table).
  - `callWaiterAction()` → `{ ok }`, one open call per table (10 per 10 min).
  - `feedbackAction({ rating 1–5, comment? ≤500 })` → `{ ok }`, once per visit. Works after the visit has ended; the goodbye screen asks for it.
- **`GET /api/guest/state?menu={version}`**: backup for the socket, answered from memory. Cookie only; 401 `{ ended: true }` when the visit is over. Adds `menu` (a guest menu snapshot) when the server holds one other than `version`. `no-store`.

### Staff live board (phase 6, live)
- **`GET /api/staff/{slug}/live?v={version}&menu=..&tables=..&team=..&restaurant=..&feedback=..`** (each the `origin.seq` the screen holds): backup for the socket, answered from memory. Session + membership; the board is left out when `v` is current, and `sections` lists only what differs. 401 signed out, 404 not a member. `no-store`.
  - `board`: `{ orders: [{ id, number, status, note, tableId, table, guest, totalPaise, placedAt, lines: [{ name, variant, qty }] }], calls: [{ id, type, tableId, table, guest, at }], tables: [{ id, label, since, guests, totalPaise }] }`. `orders` includes what was served to guests still seated; `tables` includes free ones (`since: null`).
- **Actions** (`actions/live.ts`, any staff role, bound to slug) → `{ ok, message?, live? }`, where `live` is `{ board, now, origin, seq }`:
  - `moveOrdersAction({ orderIds (1–50), from, to })`: stages `placed`, `preparing`, `ready`, `served`, or to `cancelled`. Refused if an order is no longer at `from`; repeating a move is harmless.
  - `answerCallAction(callId)`: someone is going to the table; closes the call.
  - `closeTableAction(tableId)`: ends the visits, serves what is in the kitchen, clears calls. Refused while the table has a new order.
- **Pages**: `/dashboard/{slug}` (live orders), `/feedback`, `/setup`.

## Errors
Actions return `{ ok: true, data } | { ok: false, error: { code, message } }` for expected failures (validation, rate limit, not found). Unexpected errors throw and are logged.

## Realtime (Socket.IO, path `/realtime`, WebSocket only)
- **Staff**: connect with `auth: { slug, have }` and the session cookie. `have` is `{ menu: "origin.seq" }`, the versions already held. Events:
  - `you` `{ role }` on connect.
  - `board` `{ board, now, origin, seq }`.
  - `section` `{ name, data, origin, seq, at }`, `name` one of `menu`, `tables`, `team`, `restaurant`, `feedback`: on connect only if it differs from `have`, then after every change (ADR-023).
- **Guest**: connect with `auth: { have: { menu: version } }` (no slug); the `restro_guest` cookie names the visit → `visit` events for that visit, and `menu` `{ data, origin, seq, at }` whenever the restaurant's guest menu changes (on connect only if it differs from `version`) (ADR-024).
- A full snapshot arrives on connect and after every change. `seq` only grows within one server run (`origin`), so clients ignore older ones.
- Errors: `no_access` (stop trying), `try_later` (retry). At most 6 sockets per guest visit.
- Clients send nothing: all changes go through Server Actions.
