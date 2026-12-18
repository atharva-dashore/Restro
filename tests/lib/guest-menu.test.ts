import { describe, expect, it } from "vitest";
import { menuVersion, toGuestMenu } from "@/lib/guest-menu";

const dish = (id: string, over: Partial<{ isAvailable: boolean; priceMinor: number }> = {}) => ({
  id,
  name: `Dish ${id}`,
  description: null,
  diet: "veg" as const,
  priceMinor: 10000,
  isAvailable: true,
  variants: [{ id: `${id}-v`, name: "Half", priceMinor: 6000 }],
  ...over,
});

describe("toGuestMenu", () => {
  it("keeps visible categories with dishes, in order, in guest terms", () => {
    const menu = [
      { id: "a", name: "Starters", isActive: true, items: [dish("1"), dish("2", { isAvailable: false })] },
      { id: "b", name: "Hidden", isActive: false, items: [dish("3")] },
      { id: "c", name: "Empty", isActive: true, items: [] },
      { id: "d", name: "Mains", isActive: true, items: [dish("4", { priceMinor: 25000 })] },
    ];
    const g = toGuestMenu(menu);
    expect(g.map((c) => c.name)).toEqual(["Starters", "Mains"]);
    expect(g[0].items[1]).toMatchObject({ id: "2", available: false, pricePaise: 10000, variants: [{ id: "2-v", name: "Half", pricePaise: 6000 }] });
    expect(g[1].items[0].pricePaise).toBe(25000);
  });
});

describe("menuVersion", () => {
  it("is the same for the same menu and changes with any detail", () => {
    const one = toGuestMenu([{ id: "a", name: "Starters", isActive: true, items: [dish("1")] }]);
    const same = toGuestMenu([{ id: "a", name: "Starters", isActive: true, items: [dish("1")] }]);
    const sold = toGuestMenu([{ id: "a", name: "Starters", isActive: true, items: [dish("1", { isAvailable: false })] }]);
    const price = toGuestMenu([{ id: "a", name: "Starters", isActive: true, items: [dish("1", { priceMinor: 10100 })] }]);
    expect(menuVersion(one)).toBe(menuVersion(same));
    expect(new Set([menuVersion(one), menuVersion(sold), menuVersion(price)]).size).toBe(3);
  });
});
