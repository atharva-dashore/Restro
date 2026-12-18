import type { Metadata } from "next";
import { Suspense } from "react";
import { SetupTab } from "@/components/staff/live-tab";
import { TabSkeleton } from "@/components/staff/tab-skeleton";

export const metadata: Metadata = { title: "Setup" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<TabSkeleton title="Get ready for guests" rows={4} />}>
      <SetupTab />
    </Suspense>
  );
}
