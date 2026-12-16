import { describe, expect, it } from "vitest";
import { typographic } from "@/lib/text";

describe("typographic", () => {
  it("curls apostrophes and quotes", () => {
    expect(typographic("Daxi's Restro")).toBe("Daxi’s Restro");
    expect(typographic(`"Mom's" kitchen`)).toBe("“Mom’s” kitchen");
  });
});
