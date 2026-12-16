import type { Metadata } from "next";
import { Suspense } from "react";
import { RestaurantForm } from "@/components/staff/restaurant-form";
import { can } from "@/lib/permissions";
import { updateRestaurant } from "@/server/actions/restaurant";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { restaurant, role } = await requireStaff(slug);
  return (
    <>
      <header className="mb-8">
        <h1 className="font-display-tight text-[2.25rem]">Restaurant details</h1>
        <p className="mt-1.5 text-tone-4">Menu link: /r/{restaurant.slug}</p>
      </header>
      <RestaurantForm
        mode="edit"
        action={updateRestaurant.bind(null, restaurant.slug)}
        readOnly={!can(role, "restaurant.update")}
        initial={{
          name: restaurant.name,
          locality: restaurant.locality ?? "",
          address: restaurant.address ?? "",
          phone: restaurant.phone ?? "",
          accentColor: restaurant.accentColor ?? "",
        }}
      />
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/[slug]/settings">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading…</p>}>
      <Settings params={params} />
    </Suspense>
  );
}
