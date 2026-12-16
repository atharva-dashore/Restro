import type { Metadata } from "next";
import { Suspense } from "react";
import { SetupList, setupSteps } from "@/components/staff/setup-list";
import { getSetupCounts } from "@/server/queries/setup";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Setup" };

async function Setup({ params }: { params: Promise<{ slug: string }> }) {
  const { restaurant } = await requireStaff((await params).slug);
  return <SetupList steps={setupSteps(restaurant, await getSetupCounts(restaurant.id))} />;
}

export default function Page({ params }: PageProps<"/dashboard/[slug]/setup">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading…</p>}>
      <Setup params={params} />
    </Suspense>
  );
}
