import type { Metadata } from "next";
import { Suspense } from "react";
import { TablesSkeleton, TablesTab } from "@/components/staff/tables-tab";

export const metadata: Metadata = { title: "Tables" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<TablesSkeleton />}>
      <TablesTab />
    </Suspense>
  );
}
