import type { Metadata } from "next";
import { Suspense } from "react";
import { RestaurantForm } from "@/components/staff/restaurant-form";
import { createRestaurant } from "@/server/actions/restaurant";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Set up your restaurant" };

async function Onboarding() {
  const user = await requireUser("/onboarding");
  return (
    <>
      <header className="mb-8">
        <h1 className="font-display-tight text-[2.5rem]">Set up your restaurant</h1>
        <p className="mt-2 max-w-[60ch] text-tone-4">
          Hi {user.name.split(" ")[0]}. These details appear on your guests’ phones when they scan a table. You can change everything except the web address later.
        </p>
      </header>
      <RestaurantForm mode="create" action={createRestaurant} initial={{ name: "", slug: "", locality: "", address: "", phone: "", accentColor: "" }} />
    </>
  );
}

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10">
      <Suspense fallback={<p className="text-tone-4">Loading…</p>}>
        <Onboarding />
      </Suspense>
    </main>
  );
}
