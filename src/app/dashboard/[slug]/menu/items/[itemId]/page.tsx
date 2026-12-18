import type { Metadata } from "next";
import { Suspense } from "react";
import { EditItem, ItemSkeleton } from "@/components/staff/item-pages";

export const metadata: Metadata = { title: "Edit item" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<ItemSkeleton title="Edit item" />}>
      <EditItem />
    </Suspense>
  );
}
