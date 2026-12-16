import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/cn";
import type { getSetupCounts } from "@/server/queries/setup";
import type { RestaurantProfile } from "@/server/session";

type Counts = Awaited<ReturnType<typeof getSetupCounts>>;

export function setupSteps(restaurant: RestaurantProfile, c: Counts) {
  const base = `/dashboard/${restaurant.slug}`;
  return [
    { done: Boolean(restaurant.locality && restaurant.accentColor), label: "Add your area and brand colour", detail: "So guests know they’re in the right place.", href: `${base}/settings` },
    { done: c.items > 0, label: "Add your menu", detail: c.items ? `${c.items} items in ${c.categories} categories.` : "Categories, items, sizes and prices.", href: `${base}/menu` },
    { done: c.tables > 0, label: "Add tables and print QR codes", detail: c.tables ? `${c.tables} tables.` : "One QR code per table.", href: `${base}/tables` },
    { done: c.members > 1, label: "Invite your team", detail: c.members > 1 ? `${c.members} people.` : "Waiters and managers get their own sign-in.", href: `${base}/team` },
  ];
}

/** The getting-started checklist for a restaurant. */
export function SetupList({ steps }: { steps: ReturnType<typeof setupSteps> }) {
  const left = steps.filter((s) => !s.done).length;
  return (
    <>
      <h1 className="font-display-tight text-[2.25rem]">{left ? "Get ready for guests" : "You’re ready for guests"}</h1>
      <p className="mt-1.5 text-tone-4">{left ? `${left} of ${steps.length} steps left.` : "Everything is set up."}</p>
      <ol className="mt-6 max-w-2xl border-t border-tone-2">
        {steps.map((s, i) => (
          <li key={s.label} className="border-b border-tone-2">
            <Link href={s.href} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3 py-4 hover:bg-tone-1">
              <span
                aria-hidden
                className={cn("grid size-7 place-items-center border-[1.5px] text-sm font-bold", s.done ? "border-key bg-key text-stock" : "border-key")}
              >
                {s.done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span>
                <span className="block font-semibold">
                  {s.label}
                  <span className="sr-only">{s.done ? " (done)" : " (to do)"}</span>
                </span>
                <span className="block text-sm text-tone-4">{s.detail}</span>
              </span>
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
