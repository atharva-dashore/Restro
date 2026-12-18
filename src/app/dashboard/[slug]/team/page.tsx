import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamSkeleton, TeamTab } from "@/components/staff/team-tab";

export const metadata: Metadata = { title: "Team" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamTab />
    </Suspense>
  );
}
