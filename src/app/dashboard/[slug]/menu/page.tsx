import type { Metadata } from "next";
import { Suspense } from "react";
import { MenuEditor, MenuSkeleton } from "@/components/staff/menu-editor";

export const metadata: Metadata = { title: "Menu" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <MenuEditor />
    </Suspense>
  );
}
