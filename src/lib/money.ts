/**
 * Money is stored as integer minor units (paise). These helpers are the only
 * place paise become display strings. Whole-rupee amounts drop the ".00".
 */
const whole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const exact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

export function formatPaise(paise: number): string {
  if (!Number.isInteger(paise)) throw new TypeError("paise must be an integer");
  return (paise % 100 === 0 ? whole : exact).format(paise / 100);
}

/** Max price for one item/variant: ₹1,00,000. Guards against typos like an extra zero run. */
export const MAX_PRICE_PAISE = 10_000_000;

/**
 * Owner-typed rupees → paise. Accepts "160", "99.5", "1,250.00", "₹ 160".
 * Returns null for anything else (no floats ever reach the DB).
 */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return paise <= MAX_PRICE_PAISE ? paise : null;
}

/** Paise → the plain rupee string an edit field shows ("160", "99.50"). */
export function paiseToInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}
