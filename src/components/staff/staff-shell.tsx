import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL } from "@/lib/permissions";
import { typographic } from "@/lib/text";
import { signOut } from "@/server/actions/auth";
import { listMyRestaurants, requireStaff } from "@/server/session";
import { StaffNav } from "./staff-nav";

/**
 * Staff chrome for one restaurant. Everything here is read from that restaurant's
 * row and the user's membership: nothing is fixed to a particular tenant.
 */
export async function StaffShell({ slug, children }: { slug: string; children: React.ReactNode }) {
  const { user, restaurant, role } = await requireStaff(slug);
  const mine = await listMyRestaurants(user.id);
  const base = `/dashboard/${restaurant.slug}`;
  const items = [
    { href: base, label: "Live orders" },
    { href: `${base}/feedback`, label: "Feedback" },
    { href: `${base}/menu`, label: "Menu" },
    { href: `${base}/tables`, label: "Tables" },
    { href: `${base}/team`, label: "Team" },
    { href: `${base}/settings`, label: "Settings" },
  ];

  return (
    <div className="min-h-dvh">
      <header className="border-b-2 border-key pt-safe print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 pt-5">
          <div className="min-w-0">
            <p className="font-display-tight truncate text-[1.75rem]">{typographic(restaurant.name)}</p>
            <p className="text-sm text-tone-4">
              {user.name} · {ROLE_LABEL[role]}
              {mine.length > 1 ? (
                <>
                  {" · "}
                  <Link href="/dashboard" className="font-semibold text-key underline">
                    Switch restaurant
                  </Link>
                </>
              ) : null}
            </p>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut aria-hidden />
              Sign out
            </Button>
          </form>
          <div className="w-full">
            <StaffNav items={items} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}

export function StaffShellFallback() {
  return (
    <div className="min-h-dvh">
      <header className="h-[124px] border-b-2 border-key" />
      <p className="mx-auto max-w-6xl px-5 py-8 text-tone-4">Loading…</p>
    </div>
  );
}
