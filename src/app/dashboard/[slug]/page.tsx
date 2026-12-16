import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LiveBoard } from "@/components/staff/live-board";
import { SetupList, setupSteps } from "@/components/staff/setup-list";
import { can } from "@/lib/permissions";
import { answerCallAction, closeTableAction, moveOrdersAction } from "@/server/actions/live";
import { liveSnapshot } from "@/server/live/hub";
import { getSetupCounts } from "@/server/queries/setup";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Live orders" };

/** Home of the staff area: the live board. Until there is a menu and a table, the setup checklist. */
async function Home({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { restaurant, role } = await requireStaff(slug);
  const [snapshot, counts] = await Promise.all([liveSnapshot(restaurant.id), getSetupCounts(restaurant.id)]);
  const steps = setupSteps(restaurant, counts);
  const manages = can(role, "restaurant.update");
  if (manages && (!counts.items || !counts.tables)) return <SetupList steps={steps} />;
  const left = steps.filter((s) => !s.done).length;

  return (
    <>
      {manages && left ? (
        <p className="mb-5 text-tone-4">
          {left} setup {left === 1 ? "step" : "steps"} left.{" "}
          <Link href={`/dashboard/${restaurant.slug}/setup`} className="font-semibold text-key underline">
            Finish setup
          </Link>
        </p>
      ) : null}
      <LiveBoard
        slug={restaurant.slug}
        initial={snapshot}
        moveOrders={moveOrdersAction.bind(null, slug)}
        answerCall={answerCallAction.bind(null, slug)}
        closeTable={closeTableAction.bind(null, slug)}
      />
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/[slug]">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading orders…</p>}>
      <Home params={params} />
    </Suspense>
  );
}
