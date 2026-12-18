import type { Diet } from "@/components/ui/diet-mark";
import type { Snapshot } from "@/lib/snapshot";

export type GuestItem = {
  id: string;
  name: string;
  description: string | null;
  diet: Diet | null;
  pricePaise: number;
  available: boolean;
  variants: { id: string; name: string; pricePaise: number }[];
};
export type GuestCategory = { id: string; name: string; items: GuestItem[] };
/** A guest menu as pushed to open phones (ADR-024). */
export type GuestMenuPush = Snapshot<GuestCategory[]>;

type StaffMenu = {
  name: string;
  id: string;
  isActive: boolean;
  items: { id: string; name: string; description: string | null; diet: Diet | null; priceMinor: number; isAvailable: boolean; variants: { id: string; name: string; priceMinor: number }[] }[];
}[];

/**
 * What guests see of the staff menu: visible categories that have dishes, in the owner's order.
 * The one place this is decided, for the page and for the pushes alike.
 */
export const toGuestMenu = (menu: StaffMenu): GuestCategory[] =>
  menu
    .filter((c) => c.isActive && c.items.length > 0)
    .map((c) => ({
      id: c.id,
      name: c.name,
      items: c.items.map((i) => ({
        id: i.id,
        name: i.name,
        description: i.description,
        diet: i.diet,
        pricePaise: i.priceMinor,
        available: i.isAvailable,
        variants: i.variants.map((v) => ({ id: v.id, name: v.name, pricePaise: v.priceMinor })),
      })),
    }));

/** A short fingerprint of a guest menu (FNV-1a), so a phone can say which one it shows. */
export function menuVersion(menu: GuestCategory[]): string {
  const text = JSON.stringify(menu);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + "." + text.length.toString(36);
}
