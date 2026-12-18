/**
 * What an edit form shows, as text. A form sends the one it was opened with, so a save
 * can tell whether someone else changed the same thing meanwhile (ADR-023).
 */
type Item = {
  categoryId: string;
  name: string;
  description: string | null;
  diet: string | null;
  priceMinor: number;
  isAvailable: boolean;
  variants: { id: string; name: string; priceMinor: number }[];
};
/** A dish. Its position in the menu is left out: moving a dish is not a conflict. */
export const itemFingerprint = (i: Item) =>
  JSON.stringify([i.categoryId, i.name, i.description, i.diet, i.priceMinor, i.isAvailable, i.variants.map((v) => [v.id, v.name, v.priceMinor])]);

type Profile = { name: string; locality: string | null; address: string | null; phone: string | null; accentColor: string | null };
/** The restaurant details on the Settings tab. */
export const profileFingerprint = (p: Profile) => JSON.stringify([p.name, p.locality, p.address, p.phone, p.accentColor]);
