"use client";

import { useState } from "react";
import Link from "next/link";
import { can } from "@/lib/permissions";
import { answerCallAction, closeTableAction, moveOrdersAction } from "@/server/actions/live";
import { LiveBoard } from "./live-board";
import { SetupList, setupSteps } from "./setup-list";
import { useSection, useSetupCounts, useStaff, useStartBoard } from "./staff-live";

/** Home of the staff area: the live board, from the dashboard's live copy. Until there is a menu and a table, the setup checklist. */
export function LiveTab() {
  const { slug, base, role } = useStaff();
  const steps = setupSteps(useSection("restaurant"), useSetupCounts());
  const initial = useStartBoard();
  const [actions] = useState(() => ({
    moveOrders: moveOrdersAction.bind(null, slug),
    answerCall: answerCallAction.bind(null, slug),
    closeTable: closeTableAction.bind(null, slug),
  }));
  const manages = can(role, "restaurant.update");
  if (manages && (!steps[1].done || !steps[2].done)) return <SetupList steps={steps} />;
  const left = steps.filter((s) => !s.done).length;

  return (
    <>
      {manages && left ? (
        <p className="mb-5 text-tone-4">
          {left} setup {left === 1 ? "step" : "steps"} left.{" "}
          <Link href={`${base}/setup`} className="font-semibold text-key underline">
            Finish setup
          </Link>
        </p>
      ) : null}
      <LiveBoard initial={initial} {...actions} />
    </>
  );
}

/** The setup checklist on its own page, from the same live copies. */
export function SetupTab() {
  return <SetupList steps={setupSteps(useSection("restaurant"), useSetupCounts())} />;
}

/** Stands in for the board only while the very first copy is on its way. */
export function LiveSkeleton() {
  return (
    <div data-skeleton role="status" aria-label="Opening Live orders">
      <h1 className="mb-6 font-display-tight text-[2.25rem]">Live orders</h1>
      <div aria-hidden className="grid items-start gap-x-5 gap-y-8 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <div className="h-11 bg-tone-2" />
            <div className="mt-3 h-24 bg-tone-1" />
          </div>
        ))}
      </div>
    </div>
  );
}
