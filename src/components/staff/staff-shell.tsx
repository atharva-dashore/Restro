import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL } from "@/lib/permissions";
import { typographic } from "@/lib/text";
import { signOut } from "@/server/actions/auth";
import { listMyRestaurants, requireStaff } from "@/server/session";
import { Suspense } from "react";
import { env } from "@/lib/env";
import { liveSnapshot } from "@/server/live/hub";
import { primeRestaurant, readSection } from "@/server/live/sections";
import { ConnectionNotice, RestaurantName, StaffLive } from "./staff-live";
import { SoundToggle } from "./shell-board";
import { StaffNav, type NavItem } from "./staff-nav";

/**
 * Staff chrome for one restaurant. Everything here is read from that restaurant's
 * row and the user's membership: nothing is fixed to a particular tenant.
 */
export async function StaffShell({ slug, children }: { slug: string; children: React.ReactNode }) {
  const { user, restaurant, role } = await requireStaff(slug);
  const mine = await listMyRestaurants(user.id);
  const base = `/dashboard/${restaurant.slug}`;
  // Service first (with live counts), then setup.
  const items: NavItem[] = [
    { href: base, label: "Floor", live: "floor" },
    { href: `${base}/kitchen`, label: "Kitchen", live: "kitchen", after: true },
    { href: `${base}/menu`, label: "Menu" },
    { href: `${base}/tables`, label: "Tables" },
    { href: `${base}/team`, label: "Team" },
    { href: `${base}/feedback`, label: "Feedback" },
    { href: `${base}/settings`, label: "Settings" },
  ];

  // The first copy of each tab's data comes with the page; after that the server sends changes (ADR-023).
  const first = {
    restaurant: Promise.resolve(primeRestaurant(restaurant)),
    menu: readSection("menu", restaurant.id),
    tables: readSection("tables", restaurant.id),
    team: readSection("team", restaurant.id),
    feedback: readSection("feedback", restaurant.id),
  };

  return (
    <StaffLive slug={restaurant.slug} role={role} userId={user.id} site={env.APP_URL} first={first} firstBoard={liveSnapshot(restaurant.id)}>
      <div className="min-h-dvh">
        <header className="pt-safe print:hidden">
          {/* The restaurant's name on a spot band, framed with the label's double rule (DESIGN.md). */}
          <div className="bg-spot p-1.5 text-stock">
            <div className="border border-stock/60">
              <div className="mx-auto flex max-w-[calc(72rem-14px)] flex-wrap items-center justify-between gap-x-5 gap-y-3 px-[13px] pt-3.5 pb-3">
                <div className="min-w-0">
                  <p className="font-display-tight truncate text-[1.625rem] sm:text-[2.125rem]">
                    <Suspense fallback={typographic(restaurant.name)}>
                      <RestaurantName />
                    </Suspense>
                  </p>
                  <p className="mt-1 text-sm text-stock/90">
                    {user.name} · {ROLE_LABEL[role]}
                    {mine.length > 1 ? (
                      <>
                        {" · "}
                        <Link href="/dashboard" className="font-semibold text-stock underline">
                          Switch restaurant
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <SoundToggle />
                  <form action={signOut}>
                    <Button type="submit" size="sm" className="h-10 border-stock bg-transparent text-stock hover:bg-stock/10 active:bg-stock/10">
                      <LogOut aria-hidden />
                      Sign out
                    </Button>
                  </form>
                </div>
              </div>
            </div>
          </div>
          <div className="border-b-2 border-key">
            <div className="mx-auto max-w-6xl px-2">
              <StaffNav items={items} />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-8 print:max-w-none print:p-0">
          <ConnectionNotice />
          {children}
        </main>
      </div>
    </StaffLive>
  );
}

export function StaffShellFallback() {
  return (
    <div className="min-h-dvh">
      <header role="status" aria-label="Opening">
        <div className="bg-spot p-1.5">
          <div aria-hidden className="h-[84px] border border-stock/60 max-sm:h-[76px]">
            <div className="mx-auto max-w-[calc(72rem-14px)] px-[13px] pt-4">
              <div className="h-7 w-52 bg-stock/20" />
              <div className="mt-2 h-4 w-32 bg-stock/20" />
            </div>
          </div>
        </div>
        <div aria-hidden className="h-[52px] border-b-2 border-key" />
      </header>
    </div>
  );
}
