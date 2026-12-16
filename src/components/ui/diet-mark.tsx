import { cn } from "@/lib/cn";

export type Diet = "veg" | "non_veg" | "egg" | "vegan";

const LABEL: Record<Diet, string> = {
  veg: "Vegetarian",
  vegan: "Vegan",
  egg: "Contains egg",
  non_veg: "Non-vegetarian",
};

/**
 * Food marks. Veg and non-veg follow FSSAI exactly (green square + dot,
 * brown square + triangle). Egg and vegan have no FSSAI symbol, so each gets
 * its own shape, never colour alone: egg = rounded frame + upright egg,
 * vegan = square + leaf.
 */
export function DietMark({ diet, className }: { diet: Diet; className?: string }) {
  const color = diet === "non_veg" ? "text-nonveg" : diet === "egg" ? "text-egg" : "text-veg";
  return (
    <svg viewBox="0 0 14 14" role="img" aria-label={LABEL[diet]} className={cn("size-3.5 shrink-0", color, className)}>
      <rect
        x="0.75"
        y="0.75"
        width="12.5"
        height="12.5"
        rx={diet === "egg" ? 3.5 : 0}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      {diet === "non_veg" ? (
        <path d="M7 3.6 10.2 9.6H3.8Z" fill="currentColor" />
      ) : diet === "egg" ? (
        <path d="M7 3.2C8.6 3.2 9.6 5.6 9.6 7.4 9.6 9 8.5 10.4 7 10.4S4.4 9 4.4 7.4C4.4 5.6 5.4 3.2 7 3.2Z" fill="currentColor" />
      ) : diet === "vegan" ? (
        <path d="M3.6 10.4C3.6 6.2 6.2 3.6 10.4 3.6 10.4 7.8 7.8 10.4 3.6 10.4Z" fill="currentColor" />
      ) : (
        <circle cx="7" cy="7" r="3" fill="currentColor" />
      )}
    </svg>
  );
}
