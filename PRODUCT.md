# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Guests** at a restaurant table in India (first pilot: a family restaurant in Korba, Chhattisgarh). They scan a QR on the table with their own phone, often one-handed, in mixed lighting, on mid-range Android phones and patchy mobile data. Wide range of ages and digital comfort; many have never used a table-ordering app. Their job: see the menu, order, and get a waiter's attention without waving or waiting.
- **Staff** (waiters, captains, managers) on a shared tablet or laptop at the counter during service. Their job: notice every new order and request quickly, know which table it is for, and mark it handled.
- **Owners** who sign up, set up the menu and tables, print QR codes, and invite staff. Often not technical.

## Product Purpose
Lets guests order and call for service from their table without an app download or signup, and gives staff one live view of everything the floor needs. Success: guests order without help on the first try; no order or waiter call is missed; an owner goes from signup to printed QR codes in one sitting.

## Positioning
The restaurant stays the brand. Guests see the restaurant's name and logo, in an experience that feels made for that restaurant; Restro sits quietly behind it ("Powered by Restro"). Zero friction for guests: scan, type a first name, order.

## Operating Context
- Guest entry is always a table QR → `/r/{restaurant}/t/{table}`; the table is known before the guest does anything.
- Dining is social: several people at one table may each scan and order.
- Staff screens run all service long next to noise and other tasks; alerts must be noticeable without being frantic.
- Indian context: prices in ₹ (INR), veg/non-veg marking is expected by guests, menus mix English names with Indian dish names, sizes like Half/Full and Large/Small.

## Capabilities and Constraints
- MVP: QR → name → menu (categories, veg/non-veg/egg/vegan, variants) → cart → order → live status; one-tap waiter call; feedback; staff live dashboard with order status flow and requests; menu and table management; QR sheet; staff roles; multi-tenant.
- Later: payments (UPI, card, wallet), GST bills, WhatsApp bill, quick requests (water, finger bowl, cleaning, cutlery), subscriptions, POS.
- Tenant theming: each restaurant supplies its name and logo, and may set one accent colour. The interface must stay legible and on-brand whatever colour an owner picks.
- Language: English only at launch; all UI strings must be i18n-ready for Hindi and regional languages later.
- Stack: Next.js 16, Tailwind CSS 4, shadcn/ui, Postgres. Guest UI is mobile-first.

## Brand Commitments
- "Restro" is a **working name** and may change; keep the product name in one place (copy constants), not baked into artwork.
- The owner's stated qualities: premium, elegant, smooth, trustworthy and credible, simple, beginner-friendly, with real impact.

## Evidence on Hand
- Pilot restaurant's real menu: `public/SampleMenu.md` (Daxi's Restro, Korba; 38 categories; Large/Small and Half/Full prices; no photos).
- No customer testimonials, metrics, logos or press yet — do not fabricate any.

## Product Principles
1. **The restaurant is the hero.** Restro's identity never competes with the restaurant's.
2. **First-time success.** A guest who has never seen the app orders correctly without help.
3. **Never miss a table.** Every order and request is visible, attributable to a table, and acknowledged.
4. **Calm under load.** Busy service means many events; the interface stays ordered, not alarming.
5. **Honest money.** Prices, totals and order status are always exact and unambiguous.

## Accessibility & Inclusion
WCAG 2.2 AA. Large touch targets for one-handed use; legible at arm's length in dim restaurant light; colour never the only signal (veg/non-veg uses the standard symbol shape as well as colour); works on low-end Android and slow networks; respects reduced motion.
