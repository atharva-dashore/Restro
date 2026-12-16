/**
 * Tenant accent → "spot ink" CSS variables.
 *
 * A restaurant picks one brand colour. The guest UI prints light text on it
 * (bands, cart bar) and uses it for large figures on the stock paper, so it
 * must reach 4.5:1 against STOCK. Colours that are too light are darkened by
 * mixing toward KEY ink until they pass; the hue family is kept.
 */
export const STOCK = "#F6F5F1";
export const KEY = "#1A1916";
export const DEFAULT_SPOT = "#12664F";
/** Gold means only "in your order". */
export const GOLD = "#F2B21B";
/** Accents whose hue sits this close to gold would blur "brand" and "in your order". */
export const GOLD_HUE_GUARD = 20;
export const MIN_CONTRAST = 4.5;

type RGB = readonly [number, number, number];

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseHex(input: string): RGB | null {
  const m = HEX.exec(input.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = Number.parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function luminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number {
  const la = luminance(parseHex(a) ?? [0, 0, 0]);
  const lb = luminance(parseHex(b) ?? [0, 0, 0]);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Linear sRGB-space mix; t = 0 → a, t = 1 → b. */
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Returns a colour that keeps `hex`'s hue family and passes MIN_CONTRAST on STOCK. */
export function ensureSpot(hex: string | null | undefined): string {
  const rgb = hex ? parseHex(hex) : null;
  if (!rgb) return DEFAULT_SPOT;
  const key = parseHex(KEY)!;
  for (let t = 0; t <= 1; t += 0.05) {
    const candidate = toHex(mix(rgb, key, t));
    if (contrast(candidate, STOCK) >= MIN_CONTRAST) return candidate;
  }
  return KEY;
}

/** HSL hue (degrees) and saturation (0–1) of a colour. */
function hueSat([r, g, b]: RGB): { hue: number; sat: number } {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  if (d === 0) return { hue: 0, sat: 0 };
  const l = (max + min) / 2;
  const sat = d / (1 - Math.abs(2 * l - 1));
  let hue = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  hue *= 60;
  return { hue: hue < 0 ? hue + 360 : hue, sat };
}

/** True when the tenant accent is a saturated yellow/orange close enough to gold to be confused with it. */
export function nearGold(hex: string | null | undefined): boolean {
  const rgb = hex ? parseHex(hex) : null;
  if (!rgb) return false;
  const a = hueSat(rgb);
  const g = hueSat(parseHex(GOLD)!);
  const dist = Math.min(Math.abs(a.hue - g.hue), 360 - Math.abs(a.hue - g.hue));
  return a.sat > 0.3 && dist < GOLD_HUE_GUARD;
}

export type SpotVars = {
  "--spot": string;
  "--spot-ink": string;
  "--spot-wash": string;
  /** The "in your order" fill and its text; switches to key ink when the brand is gold-like. */
  "--gold": string;
  "--on-gold": string;
  /** Inner rule on the in-order fill; only drawn when it is key ink, so it never matches a selected chip. */
  "--gold-rule": string;
};

/** CSS custom properties for a tenant scope. Pure, so it runs on the server. */
export function spotVars(accent: string | null | undefined): SpotVars {
  const spot = ensureSpot(accent);
  const s = parseHex(spot)!;
  return {
    "--spot": spot,
    "--spot-ink": toHex(mix(s, parseHex(KEY)!, 0.25)),
    "--spot-wash": toHex(mix(s, parseHex(STOCK)!, 0.9)),
    "--gold": nearGold(accent) ? KEY : GOLD,
    "--on-gold": nearGold(accent) ? STOCK : KEY,
    "--gold-rule": nearGold(accent) ? "rgb(246 245 241 / 0.7)" : "transparent",
  };
}
