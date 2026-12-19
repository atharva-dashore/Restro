"use client";

import { useState } from "react";
import Link from "next/link";
import { can } from "@/lib/permissions";
import { answerCallAction, closeTableAction, moveOrdersAction } from "@/server/actions/live";
import { FloorBoard } from "./floor-board";
import { KitchenBoard, LANES } from "./kitchen-board";
import type { BoardActions } from "./live-board";
import { SetupList, setupSteps } from "./setup-list";
import { useSection, useSetupCounts, useStaff, useStartBoard } from "./staff-live";

/** The board to start from and the live actions, bound to this restaurant once. */
function useBoardStart() {
  const { slug } = useStaff();
  const initial = useStartBoard();
  const [actions] = useState<BoardActions>(() => ({
    moveOrders: moveOrdersAction.bind(null, slug),
    answerCall: answerCallAction.bind(null, slug),
    closeTable: closeTableAction.bind(null, slug),
  }));
  return { initial, actions };
}

/** Home of the staff area: calls and open tables. Until there is a menu and a table, the setup checklist. */
export function FloorTab() {
  const { base, role } = useStaff();
  const steps = setupSteps(useSection("restaurant"), useSetupCounts());
  const { initial, actions } = useBoardStart();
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
      <FloorBoard initial={initial} actions={actions} />
    </>
  );
}

/** What to cook and carry, from the same live copy as the Floor. */
export function KitchenTab() {
  const { initial, actions } = useBoardStart();
  return <KitchenBoard initial={initial} actions={actions} />;
}

/** The setup checklist on its own page, from the same live copies. */
export function SetupTab() {
  return <SetupList steps={setupSteps(useSection("restaurant"), useSetupCounts())} />;
}

function StripSkeleton() {
  return <div aria-hidden className="mb-6 h-[66px] border-[1.5px] border-tone-2" />;
}

/** Stands in for the Floor only while the very first copy is on its way. */
export function FloorSkeleton() {
  return (
    <div data-skeleton role="status" aria-label="Opening the floor">
      <StripSkeleton />
      <div aria-hidden className="grid items-start gap-x-6 gap-y-8 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
        <div className="h-40 border-2 border-tone-2" />
        <div>
          <div className="h-10 border-b-2 border-tone-2" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="mt-3 h-14 bg-tone-1" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Stands in for the Kitchen only while the very first copy is on its way. */
export function KitchenSkeleton() {
  return (
    <div data-skeleton role="status" aria-label="Opening the kitchen">
      <StripSkeleton />
      <div aria-hidden className="grid items-start gap-4 md:grid-cols-3">
        {LANES.map((l) => (
          <div key={l.stage} className="bg-tone-1 max-md:not-first:hidden md:min-h-[28rem]">
            <div className="h-11 bg-tone-2" />
          </div>
        ))}
      </div>
    </div>
  );
}
