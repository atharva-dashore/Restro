import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveSkeleton, LiveTab } from "@/components/staff/live-tab";

export const metadata: Metadata = { title: "Live orders" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<LiveSkeleton />}>
      <LiveTab />
    </Suspense>
  );
}
