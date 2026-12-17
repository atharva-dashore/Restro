# Project — Restro

## What it is
A multi-tenant web app that lets restaurant guests order and request service from their table, and gives staff one live screen for everything happening on the floor.

## Who uses it
- **Guest** — scans the table QR, types a name (no signup), browses the menu, orders, calls a waiter, leaves feedback.
- **Staff** (owner / manager / staff roles) — logs in, sees live orders and requests by table, updates status, manages menu and tables.
- **Owner** — signs up, creates the restaurant (the tenant), invites staff, later manages the subscription.

## Guest flow (MVP)
1. Scan QR → `/r/{restaurantSlug}/t/{tableToken}`; the token identifies restaurant + table.
2. Enter name → guest session cookie for this visit.
3. Browse menu (categories, veg/non-veg markers, variants like Large/Small) → cart → place order.
4. Confirmation screen with live order status.
5. One-tap "Call waiter"; confirmation that staff were notified.
6. Feedback at the end of the visit.

## Staff flow (MVP)
- Live dashboard: incoming orders (table, items, variants, notes) and open requests; sound alert on new items.
- Order status flow: new → in the kitchen → ready → served (or cancelled). Three taps; closing the table serves the rest (ADR-021).
- Menu management: categories, items, prices, variants, photos, availability toggle.
- Tables: create/rename, generate printable QR sheet (PDF), rotate a table's QR token.
- Settings and account; staff invitations and roles.

## Out of MVP (see Roadmap.md)
Online payment (UPI/card/wallet), POS and GST integration, WhatsApp bill, quick-request buttons (water, finger bowl, cleaning, cutlery), subscription billing.

## Product qualities
Premium, smooth, trustworthy, simple, beginner-friendly. Guest UI is mobile-first and one-handed.

## Scope decisions log
- 2026-12-14 — Guests see the restaurant's brand first; each restaurant can set its name, logo and one accent colour; Restro appears only as "Powered by Restro". "Restro" is a working name. Daxi's Restro (Korba) is the pilot. English only at launch.
- 2026-12-14 — All "missing items" from the planning review accepted into scope: menu management, QR/PDF generator, order status flow, staff sound alerts, PWA, i18n readiness, audit logs, legal pages.
- 2026-12-14 — Menu items support variants (sizes/portions), driven by the owner's real sample menu (`docs/samples/SampleMenu.md`).
