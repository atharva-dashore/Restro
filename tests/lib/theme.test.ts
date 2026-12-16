import { describe, expect, it } from "vitest";
import { contrast, DEFAULT_SPOT, ensureSpot, GOLD, KEY, MIN_CONTRAST, nearGold, parseHex, spotVars, STOCK } from "@/lib/theme/accent";
import { formatPaise } from "@/lib/money";

describe("tenant accent", () => {
  it("keeps a dark-enough accent unchanged", () => {
    expect(ensureSpot("#12664F")).toBe("#12664F");
  });

  it.each(["#F2B21B", "#FF6B00", "#7FD3FF", "#FFFFFF", "#e91e63"])("darkens %s until it passes on stock", (hex) => {
    expect(contrast(ensureSpot(hex), STOCK)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("falls back to the default spot for invalid input", () => {
    expect(ensureSpot("not-a-colour")).toBe(DEFAULT_SPOT);
    expect(ensureSpot(undefined)).toBe(DEFAULT_SPOT);
    expect(parseHex("#abc")).toEqual([170, 187, 204]);
  });

  it("derives ink and wash variables", () => {
    const v = spotVars(null);
    expect(v["--spot"]).toBe(DEFAULT_SPOT);
    expect(contrast(v["--spot-ink"], STOCK)).toBeGreaterThan(contrast(v["--spot"], STOCK));
    expect(contrast(v["--spot-wash"], STOCK)).toBeLessThan(1.3);
  });
});

describe("gold guard", () => {
  it("flags gold-like accents and switches the in-order fill to key ink", () => {
    expect(nearGold("#F2B21B")).toBe(true);
    expect(nearGold("#E4A000")).toBe(true);
    expect(nearGold("#FF8C00")).toBe(true); // orange, hue 33°
    expect(spotVars("#F2B21B")["--gold"]).toBe(KEY);
    expect(spotVars("#F2B21B")["--on-gold"]).toBe(STOCK);
  });
  it("leaves other accents on gold", () => {
    for (const hex of ["#12664F", "#2C3E91", "#E4572E", "#808080"]) {
      expect(nearGold(hex)).toBe(false);
      expect(spotVars(hex)["--gold"]).toBe(GOLD);
    }
  });
});

describe("formatPaise", () => {
  it("formats whole and fractional rupees in en-IN", () => {
    expect(formatPaise(16000)).toBe("₹160");
    expect(formatPaise(12345050)).toBe("₹1,23,450.50");
    expect(formatPaise(0)).toBe("₹0");
  });
  it("rejects floats", () => {
    expect(() => formatPaise(1.5)).toThrow();
  });
});
