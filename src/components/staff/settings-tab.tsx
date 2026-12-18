"use client";

import { useState } from "react";
import { profileFingerprint } from "@/lib/fingerprint";
import { can } from "@/lib/permissions";
import { restaurantProfileSchema, type FormState } from "@/lib/validation/restaurant";
import { updateRestaurant } from "@/server/actions/restaurant";
import { RestaurantForm } from "./restaurant-form";
import { useSection, useStaff } from "./staff-live";
import { TabSkeleton } from "./tab-skeleton";

/** The Settings tab, from the dashboard's live copy. */
export function SettingsTab() {
  const { slug, role } = useStaff();
  const now = useSection("restaurant");
  const [reloads, setReloads] = useState(0);
  return (
    <>
      <header className="mb-8">
        <h1 className="font-display-tight text-[2.25rem]">Restaurant details</h1>
        <p className="mt-1.5 text-tone-4">Menu link: /r/{now.slug}</p>
      </header>
      <Details key={reloads} now={now} slug={slug} readOnly={!can(role, "restaurant.update")} startOver={() => setReloads((n) => n + 1)} />
    </>
  );
}

type Profile = ReturnType<typeof useSection<"restaurant">>;

/** Keeps what is being typed; says so when someone else changed the details meanwhile. */
function Details({ now, slug, readOnly, startOver }: { now: Profile; slug: string; readOnly: boolean; startOver: () => void }) {
  const [opened, setOpened] = useState(() => profileFingerprint(now));
  const changed = profileFingerprint(now) !== opened;
  const save = async (p: FormState, fd: FormData) => {
    const r = await updateRestaurant(slug, p, fd);
    if (r.ok) {
      const saved = restaurantProfileSchema.safeParse(Object.fromEntries(fd));
      if (saved.success) setOpened(profileFingerprint(saved.data)); // what we just saved is what we now have open
    }
    return r;
  };
  return (
    <RestaurantForm
      mode="edit"
      action={save}
      readOnly={readOnly}
      seen={opened}
      warning={
        changed && !readOnly ? (
          <>
            Someone else just changed these details.{" "}
            <button type="button" onClick={startOver} className="font-semibold text-key underline">
              Show their version
            </button>{" "}
            (what you typed here will be lost).
          </>
        ) : null
      }
      initial={{ name: now.name, locality: now.locality ?? "", address: now.address ?? "", phone: now.phone ?? "", accentColor: now.accentColor ?? "" }}
    />
  );
}

export const SettingsSkeleton = () => <TabSkeleton title="Restaurant details" rows={5} />;
