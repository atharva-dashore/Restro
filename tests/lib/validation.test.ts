import { describe, expect, it } from "vitest";
import { slugify, slugProblem } from "@/lib/slug";
import { can } from "@/lib/permissions";
import { createRestaurantSchema, fieldErrors } from "@/lib/validation/restaurant";

describe("slugs", () => {
  it("derives a clean handle from a name", () => {
    expect(slugify("Daxi's Restro")).toBe("daxis-restro");
    expect(slugify("  Café & Bar — Korba!  ")).toBe("cafe-and-bar-korba");
  });
  it("rejects bad or reserved handles", () => {
    expect(slugProblem("ab")).not.toBeNull();
    expect(slugProblem("-abc")).not.toBeNull();
    expect(slugProblem("dashboard")).not.toBeNull();
    expect(slugProblem("a--b")).not.toBeNull();
    expect(slugProblem("abc-cafe")).toBeNull();
  });
});

describe("restaurant form schema", () => {
  it("normalises empty optionals to null and uppercases colours", () => {
    const v = createRestaurantSchema.parse({ name: " ABC ", slug: "ABC-Cafe", locality: "", address: "", phone: "", accentColor: "#12664f" });
    expect(v).toEqual({ name: "ABC", slug: "abc-cafe", locality: null, address: null, phone: null, accentColor: "#12664F" });
  });
  it("reports field errors", () => {
    const r = createRestaurantSchema.safeParse({ name: "A", slug: "x", locality: "", address: "", phone: "abc", accentColor: "blue" });
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(["accentColor", "name", "phone", "slug"]);
  });
});

describe("permissions", () => {
  it("staff can take orders but not edit the menu or team", () => {
    expect(can("staff", "orders.handle")).toBe(true);
    expect(can("staff", "menu.edit")).toBe(false);
    expect(can("manager", "menu.edit")).toBe(true);
    expect(can("manager", "team.manage")).toBe(false);
    expect(can("owner", "team.manage")).toBe(true);
  });
});
