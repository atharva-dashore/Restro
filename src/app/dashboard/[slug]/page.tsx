import type { Metadata } from "next";
import { Suspense } from "react";
import { FloorSkeleton, FloorTab } from "@/components/staff/live-tab";

export const metadata: Metadata = { title: "Floor" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<FloorSkeleton />}>
      <FloorTab />
    </Suspense>
  );
}
