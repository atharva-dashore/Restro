import type { Metadata } from "next";
import { Suspense } from "react";
import { ItemSkeleton, NewItem } from "@/components/staff/item-pages";

export const metadata: Metadata = { title: "Add item" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<ItemSkeleton title="Add item" />}>
      <NewItem />
    </Suspense>
  );
}
