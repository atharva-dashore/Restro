import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsSkeleton, SettingsTab } from "@/components/staff/settings-tab";

export const metadata: Metadata = { title: "Settings" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsTab />
    </Suspense>
  );
}
