import type { Metadata } from "next";
import { Suspense } from "react";
import { FeedbackSkeleton, FeedbackTab } from "@/components/staff/feedback-tab";

export const metadata: Metadata = { title: "Feedback" };

/** No data is read here: the page opens from the dashboard's live copy (ADR-023). */
export default function Page() {
  return (
    <Suspense fallback={<FeedbackSkeleton />}>
      <FeedbackTab />
    </Suspense>
  );
}
