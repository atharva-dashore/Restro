---
name: Restro
description: QR table ordering printed as a two-ink menu label; the restaurant is the brand.
colors:
  stock: "#f6f5f1"
  key: "#1a1916"
  spot: "#12664f"
  spot-ink: "#145341"
  spot-wash: "#dfe7e1"
  gold: "#f2b21b"
  on-gold: "#1a1916"
  gold-wash: "#fcefc7"
  gold-rule: "transparent"
  tone-1: "#e9e8e2"
  tone-2: "#c9c7be"
  tone-3: "#8c8a80"
  tone-4: "#55534b"
  veg: "#1c8a3d"
  nonveg: "#8f3a1d"
  egg: "#b26b00"
  danger: "#b3261e"
typography:
  display:
    fontFamily: "Bricolage Grotesque, Mukta, ui-sans-serif, sans-serif"
    fontSize: "2.375rem"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  display-figure:
    fontFamily: "Bricolage Grotesque, Mukta, ui-sans-serif, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Bricolage Grotesque, Mukta, ui-sans-serif, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  band:
    fontFamily: "Bricolage Grotesque, Mukta, ui-sans-serif, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "0.01em"
  total:
    fontFamily: "Bricolage Grotesque, Mukta, ui-sans-serif, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Mukta, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.25
    fontFeature: "\"tnum\" 1"
  body:
    fontFamily: "Mukta, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\" 1"
  meta:
    fontFamily: "Mukta, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Mukta, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.12em"
rounded:
  none: "0px"
  tab: "4px"
  pill: "9999px"
spacing:
  rule-gap: "3px"
  chip-gap: "6px"
  row: "12px"
  gutter: "14px"
  sheet: "16px"
components:
  button-spot:
    backgroundColor: "{colors.spot}"
    textColor: "{colors.stock}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-spot-hover:
    backgroundColor: "{colors.spot-ink}"
  button-ink:
    backgroundColor: "{colors.key}"
    textColor: "{colors.stock}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.key}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.tone-1}"
  button-danger:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.danger}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  chip:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.key}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  chip-selected:
    backgroundColor: "{colors.key}"
    textColor: "{colors.stock}"
  size-tab:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.tone-4}"
    typography: "{typography.meta}"
    rounded: "{rounded.tab}"
    padding: "0 10px"
    height: "32px"
  size-tab-selected:
    textColor: "{colors.key}"
  add-button:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.key}"
    rounded: "{rounded.pill}"
    height: "40px"
    width: "104px"
  qty-stepper:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.on-gold}"
    rounded: "{rounded.pill}"
    height: "40px"
    width: "104px"
  band:
    backgroundColor: "{colors.spot}"
    textColor: "{colors.stock}"
    typography: "{typography.band}"
    rounded: "{rounded.none}"
    padding: "8px 12px 6px"
  cart-bar:
    backgroundColor: "{colors.spot}"
    textColor: "{colors.stock}"
    typography: "{typography.total}"
    rounded: "{rounded.none}"
    padding: "12px 14px"
  call-waiter:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.key}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "48px"
  text-field:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.key}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "48px"
---

# Design System: Restro

## Overview

**Creative North Star: "The Spot-ink Label"**

The guest menu is a printed label in two inks on uncoated stock, not an app made of rounded cards. Key ink (near-black) carries type and rules. One spot ink, the restaurant's own accent, prints the category bands and the primary action. Rules, bands and type carry the structure. Surfaces stay flat and edges stay square. The only rounded shapes are the controls you touch.

The tenant is the brand. A restaurant brings its name, logo and one accent colour, and that colour becomes the spot ink everywhere inside the tenant scope. Restro itself shows up only once, as the printer's imprint at the foot of the screen. The world is built for one-handed use on mid-range Android in a lit dining room: large figures, 40 to 48px touch targets, tabular rupee figures, and the primary action fixed in the thumb zone.

This system covers the guest surface (Operate mode, mobile-first). The staff dashboard reuses this world (see Staff screens).

**Key Characteristics:**
- Two inks plus one signal: key, spot (tenant), and gold only for "in your order".
- The double-rule label frame (2px outer, 3px gap, 1px inner) is the signature.
- Condensed uppercase Bricolage for names, bands and totals; Mukta for everything else.
- Square frames, bands and fields; pill-shaped touch controls.
- Hairline row rules instead of cards.
- Motion is CSS-only: short ease-out state changes, a drawer curve for sheets and the cart bar, and a global reduced-motion floor.

## Colors

Warm uncoated paper and near-black ink, with a single spot colour that the restaurant owns and a gold reserved for one meaning.

### Primary
- **Spot Ink, default Deep Bottle Green** (#12664f): category bands, the cart bar, the spot button, the table number, the current step in the status track, and the text caret. In a tenant scope it is replaced by the restaurant's accent, held at 4.5:1 or better on stock (the default sits at 6.3:1).
- **Spot Ink Deep** (#145341): pressed and hover state for spot surfaces. Tenants get spot mixed 25% toward key.
- **Spot Wash** (#dfe7e1): text selection only. Tenants get spot mixed 90% toward stock.

### Secondary
- **Order Gold** (#f2b21b) with **On-gold Key** (#1a1916): the quantity stepper fill, the one mark that means "this is in your order".
- **Gold Rule** (transparent): the 1px inner rule drawn inside the stepper. It is invisible by default and only shows for near-gold tenants (see The Gold Means Ordered Rule).

### Neutral
- **Uncoated Stock** (#f6f5f1): the page, sheet, field and outline-button ground; also the browser `theme-color`.
- **Key Ink** (#1a1916): all primary text, frames, chip and button outlines, focus rings, the selected-chip fill (16:1 on stock).
- **Tone 1, Sunk Panel** (#e9e8e2): hover and pressed fill for outlined controls.
- **Tone 2, Hairline** (#c9c7be): row dividers between menu items, order lines and status steps.
- **Tone 3, Border Grey** (#8c8a80): unselected size-tab borders, future status markers, the scrollbar thumb. Never text (3.2:1).
- **Tone 4, Secondary Ink** (#55534b): descriptions, meta, hints, "from", "Sold out", the imprint (7:1).

### Signal
- **Veg Green** (#1c8a3d), **Non-veg Brown** (#8f3a1d), **Egg Amber** (#b26b00): diet-mark strokes and fills only.
- **Danger Red** (#b3261e): field errors, the danger button, the cancelled-order notice.

### Named Rules
**The Gold Means Ordered Rule.** Gold appears only on something that is already in the guest's order. When a tenant accent is a saturated yellow or orange within 20 degrees of gold's hue (saturation above 0.3), the in-order fill switches to key ink, its text to stock, and `--gold-rule` (otherwise transparent) becomes stock at 70%, drawing a 1px inner rule. Brand and "in your order" never blur, and the key-filled mark never matches a selected chip (solid key, no inner rule).

**The Held Contrast Rule.** A tenant accent is never used as given. It is mixed toward key in 5% steps until it reaches 4.5:1 on stock, so the hue family is kept and stock text on the spot stays legible. An invalid or missing accent falls back to the default spot.

**The Tone-3 Is Not Ink Rule.** Tone 3 draws borders, disabled outlines and the scrollbar. Secondary text is always Tone 4.

## Typography

**Display Font:** Bricolage Grotesque, variable with wdth and opsz axes (with Mukta, ui-sans-serif)
**Body Font:** Mukta 400 to 700 (with ui-sans-serif, system-ui). Mukta has a Devanagari cut for the planned Hindi release.

**Character:** Bricolage set condensed (font-stretch 75%), 800 weight, uppercase and tight (0.92 leading) reads like a printed label heading. Mukta is a plain, sturdy UI face underneath it. Every figure in the body is tabular, so rupee columns line up.

### Hierarchy
- **Display** (800, 38px, 0.92, condensed uppercase): the restaurant name in the masthead. The size is fixed at 38px (2.375rem): long names wrap, balance and break rather than shrink.
- **Display figure** (800, 44px): the table number, printed in spot.
- **Headline** (800, 28px): sheet titles.
- **Band** (800, 24px, +0.01em): category names inside spot bands.
- **Total** (800, 22px): the item count and total in the cart bar.
- **Title** (Mukta 600, 17px, 1.25): menu item names and the row price.
- **Body** (Mukta 400, 15px, 1.45): greeting and running copy; button labels use 700 at 15px.
- **Meta** (Mukta 400 to 500, 13px): band meta, hints, field errors, size tabs.
- **Label** (Mukta 600, 11px, 0.12em, uppercase): the "Table" caption that names the figure directly under it.

### Named Rules
**The Condensed Is For Names Rule.** The condensed display cut sets restaurant names, the table number, bands, sheet titles and totals. Item names, prices and UI copy stay in Mukta.

**The Tabular Figures Rule.** Tabular numerals are set on the body, so every price, quantity and total aligns without per-component work. Money is formatted only by the shared paise formatter (whole rupees drop ".00", en-IN grouping).

**The Typographic Quotes Rule.** Display names pass through `typographic()` (src/lib/text.ts), which turns straight apostrophes and quotes into curly ones ("Daxi's" prints as "Daxi’s"), because uppercase condensed type makes a straight tick look like a typo.

## Layout

A single mobile column with a 14px gutter. The masthead frame, greeting, category chip rail and dock all share that gutter. Category bands run full width with 12px inner padding. Menu rows are a three-column grid (14px diet mark, flexible name column, right-aligned price and action) with 12px top and bottom padding and a hairline under each row. Order lines are one row: a flexible name column, the stepper, and a fixed 68px line-total column so totals align.

The category chips scroll horizontally with snap points, a 6px gap, a hidden scrollbar and horizontal overscroll contained. The rail's trailing 40px fades out (a mask), so a cut-off chip always signals more to the right, and 48px of end padding lets the last chip scroll clear of the fade. Bands carry a scroll margin so a jump lands below the sticky chrome.

The bottom dock is fixed and has two layers. The aside row (Call waiter, right-aligned) sits over a stock fade so content dissolves behind it, and taps pass through the fade. Below it, an opaque stock floor holds the cart bar and the "Powered by Restro" imprint, padded for the home indicator. Sheets rise from the bottom, are capped at 88dvh and 512px wide, and centre on wider screens.

The viewport is `viewport-fit=cover` with safe-area padding at top and bottom, `interactive-widget=resizes-content`, light colour scheme, and vertical overscroll disabled on the page.

## Elevation & Depth

The world is flat. Depth comes from the double rule, the solid spot bands and the stock fade under the dock, not from shadows. Exactly two soft shadows exist, and both belong to layers that float over the content.

### Shadow Vocabulary
- **Floating control** (`box-shadow: 0 6px 16px -6px rgb(26 25 22 / 0.35)`): the Call waiter pill, which floats above the cart bar.
- **Sheet lift** (`box-shadow: 0 -12px 32px -12px rgb(26 25 22 / 0.35)`): the top edge of a bottom sheet, over a 45% key scrim.

### Named Rules
**The No Hard Offset Rule.** There is no hard offset shadow anywhere. The Call waiter pill is set apart by its double rule (a 2px border plus a 1px inset outline), not by a block shadow.

## Shapes

Print geometry is square. Label frames, bands, the cart bar, sheets, text fields and status-step markers all have 0 radius. Things you tap are pills (9999px): buttons, chips, the Add button and stepper, Call waiter, and the sheet close button. Size tabs sit between the two at 4px, so they read as tabs on the label rather than as buttons.

The double rule is the recurring silhouette: a 2px outer line, a 3px gap and a 1px inner line, drawn in key on stock, or on spot with a 60% stock inner line when reversed. The sheet's top edge repeats it as a 2px border, a 3px gap and a 1px line. Outlines on controls are 1.5px key. Selection on square controls is shown by adding a 1px inset line (an inset box-shadow) to reach 2.5px, not by filling.

## Components

### Buttons
Confident ink pills that press in.
- **Shape:** fully round pill (9999px). Sizes: 36px small, 44px medium (default), 52px large, 44px square icon.
- **Spot:** spot fill, stock text, 700 weight. This is the primary action.
- **Ink:** key fill, stock text, hover at 85% key. A strong neutral action.
- **Outline (default):** 1.5px key border on stock, key text.
- **Ghost:** key text, no border.
- **Danger:** 1.5px danger border, danger text on stock.
- **Hover / Press:** spot goes to spot-ink; outline and ghost go to tone-1. Every button scales to 0.97 on press over 150ms ease-out.
- **Loading:** the variant keeps its full colour (not dimmed), a spinner leads the label, taps are ignored and `aria-busy` is set. Disabled is a different state: 45% opacity.

### Chips
- **Style:** 36px pill, 1.5px key outline, stock fill, 15px Mukta 600, snap-aligned in a horizontal rail whose trailing edge fades out as the overflow cue.
- **State:** selected prints solid key with stock text (`aria-pressed`). Hover goes to tone-1. Press scales to 0.97.

### Size Tabs
- **Style:** a real radio group. Each tab is 32px tall with a 4px radius, a 1px tone-3 border and tone-4 13px 600 text showing the name and price ("Large ₹140").
- **Selected:** border and text go to key and gain a 1px inset line.

### Add / Quantity Stepper (signature)
One 104 x 40px pill holds both states, so the row never reflows. Before the item is ordered it is an outlined "Add" button. Once added it fills with gold: minus, count, plus, with a 1.5px key outline and a 1px `--gold-rule` inner line inset 4px (transparent unless the tenant is near-gold). The gold fill fades in from stock only on the Add-to-stepper change (0 to 1 or more); a stepper that mounts already filled, as in the order sheet, is gold at once. The count slides up on each change (CSS `@starting-style`). Quantity is capped at 50.

### Menu Item Row
The diet mark, then the name (17px 600) and description (14px tone-4), then size tabs; on the right, the price and the Add or stepper control. A hairline divider sits under each row. "From" appears under the price while no size is chosen. Sold-out items show "Sold out" in tone-4 where the action would be.

### Order Line
One editable line in the order review, on a single row: the name (Mukta 600) with size and unit price below it in 14px tone-4 ("Large · ₹140 each"); the gold stepper, where reaching 0 removes the line; and the line total, bold and right-aligned in the 68px column. A hairline divider sits under each line. An empty order shows "Nothing in your order yet." in tone-4.

### Diet Mark
A 14px SVG with an accessible label. Veg and non-veg follow FSSAI exactly: a green square with a dot, and a brown square with a triangle. Egg and vegan have no FSSAI symbol, so each gets its own shape rather than colour alone: egg is a rounded-corner frame around an upright egg, vegan is a square around a leaf.

### Label Frame and Masthead
The double-rule frame, in key on stock or reversed on spot. The masthead puts the restaurant name in display type on the left (fixed 38px, curly apostrophes via `typographic()`), with optional locality in 13px tone-4, and on the right the "Table" label over the table number in spot.

### Category Band
A full-width spot strip with the category name in band type on the left and meta (item count, sizes) in 13px stock at 90% on the right.

### Cart Bar
A full-width spot button inside the reversed double rule: "1 ITEM · ₹140" in total type on the left, and "View order" with an arrow on the right. It appears only when the order has something in it, sliding up from below over 380ms on the drawer curve. Hover goes to spot-ink. Press scales to 0.985.

### Call Waiter
A 48px stock pill with a 2px key border plus a 1px key outline inset 5px (the double rule on a pill), and a bell icon. Sending shows a spinner and "Calling…". Sent turns it spot with a check and "Waiter called"; "Waiter is on the way" appears once staff answer. Both are announced politely to screen readers.

### Inputs / Fields
- **Style:** a 48px square field with a 1.5px key border on stock, 17px Mukta 500 (never under 16px, so iOS never zooms), a 14px 600 label above and a 13px tone-4 hint below.
- **Focus:** the border turns spot and gains a 1px spot inset line; no outline glow.
- **Error:** a danger border with a danger inset line, plus a 13px 600 danger message with `role="alert"`, wired through `aria-describedby`.

### Bottom Sheet
A Radix dialog that rises from the bottom (380ms drawer curve in, 220ms ease-out out) over a 45% key scrim. The top edge is the double rule. Inside: a headline title, an optional tone-4 description, a 44px outlined round close button, a scrolling body with overscroll contained, and a footer padded for the safe area. A sheet restored after a reload opens without its entrance animation.

### Status Track
A vertical list of order states, divided by hairlines. Each step has a 28px square marker: done is solid key with a check, current is solid spot with its number, future is a tone-3 outline with tone-4 text. Only the current step shows its detail line. A cancelled order replaces the track with a danger-outlined notice.

### Imprint
"Powered by Restro" in 11px tone-4, centred under the cart bar. It is the only place Restro's name appears on a guest screen.

### Motion
State changes use 150 to 200ms `--ease-out` (cubic-bezier(0.23, 1, 0.32, 1)). Sheets and the cart bar use `--ease-drawer` (cubic-bezier(0.32, 0.72, 0, 1)) at 380ms. Entrances use CSS `@starting-style`, never JS. Only transform, opacity and colours are animated. Under `prefers-reduced-motion` every animation and transition drops to 1ms. Hover styles apply only on hover-capable devices (Tailwind 4's `hover:` variant is gated on `(hover: hover)`), so taps never leave a stuck hover.

### Staff screens
Light only, on stock, up to 1152px wide. Staff screens use the default bottle-green spot; the restaurant's own colour is for its guests.

Three inks only: key, spot and gold. On staff screens gold means "someone is waiting on you" (an open call, an order nobody has accepted); red is kept for a late order's age and errors.

- **Header:** a spot band across the top, framed with the reversed double rule (6px of spot, then a 1px stock line at 60%). In it: the restaurant's name in condensed type (26px, 34px from sm up), the signed-in person, the sound switch (gold "Turn on sound" while off, a stock outline "Sound on" while on) and "Sign out". Under it, text tabs on a 2px key rule; the current tab has a 3px spot underline. Service tabs come first (Floor, Kitchen) with a gold count while someone waits, then a hairline divider, then setup tabs (Menu, Tables, Team, Feedback, Settings). On narrow screens the tabs scroll and fade out at the right edge.
- **Count strip:** a 1.5px key frame of a few figures (condensed 26px over an 11px uppercase label), split by hairlines; the last figure sits at the far right. Two by two on a phone.
- **Floor:** the count strip (tables open, guests, calls, running total), then the Calls rail and Open tables side by side from lg up (360px rail), stacked below. The rail is the label's double rule (2px, 3px gap, 1px) with a gold head while anyone calls (a plain head when nobody does): table number in condensed 34px, the call and guest, a full-width spot "On my way". Open tables are hairline rows: the table number on a spot tag (gold while that table is calling), guests, small pills for its orders (new on gold wash, cooking and served outlined, ready on spot wash), the running total, "Close table".
- **Kitchen:** the count strip (new, cooking, ready, oldest order, in red after 10 minutes), then three lanes on a tone-1 ground. Lane heads are bands: New in spot, In the kitchen in key, Ready outlined in spot (2px). On a phone the lanes are a three-way switch (New / Cooking / Ready) instead of three columns.
- **Ticket:** a 1.5px key frame on stock. A new ticket's head is gold wash (#fcefc7) over a 2px gold rule until someone accepts it; later ones a plain head with a hairline. The age turns red after 10 minutes. Dish lines, note on tone-1, one main button (spot Accept, key Mark ready, outline Mark served) and "Cancel".
- **Notice:** a key bar at the bottom with "Undo".

## Do's and Don'ts

### Do:
- **Do** put the restaurant's accent through `spotVars` / `TenantScope`, so it is darkened toward key to 4.5:1 on stock and gold is swapped for gold-like brands.
- **Do** keep gold (#f2b21b) for "in your order" only; the stepper turning gold is the confirmation.
- **Do** frame label-level containers (masthead, cart bar, sheet top) with the double rule: 2px, 3px gap, 1px.
- **Do** separate list rows with tone-2 hairlines rather than cards or gaps.
- **Do** set secondary text in tone-4 (#55534b) and keep it at 13px or larger.
- **Do** give egg and vegan their own diet-mark shapes, and keep veg and non-veg exactly as FSSAI draws them.
- **Do** keep inputs at 16px or larger, touch targets at 40px or larger, and the primary action in the bottom dock.
- **Do** animate with CSS only: `--ease-out` for state changes, `--ease-drawer` for sheets and the cart bar, `@starting-style` for entrances.
- **Do** format every price through the paise formatter and let tabular figures align it.

### Don't:
- **Don't** use tone-3 (#8c8a80) for any text.
- **Don't** use gold, or anything gold-like, for brand, highlight or decoration.
- **Don't** use a tenant accent raw, without the contrast hold.
- **Don't** add a hard offset shadow; the only shadows are the soft floating-control and sheet-lift shadows.
- **Don't** round frames, bands, fields or sheets. Rounding belongs to touch controls.
- **Don't** build the menu from photo cards on a white feed, or float a coloured cart button.
- **Don't** show Restro's name or identity anywhere except the imprint.
- **Don't** add hover styles that fire on touch devices, or motion that ignores reduced-motion.
