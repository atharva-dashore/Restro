"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Masthead } from "@/components/ui/masthead";
import { PoweredBy } from "@/components/ui/powered-by";
import type { FormState } from "@/lib/validation/restaurant";
import type { GuestOrder } from "@/server/services/guest";
import { FeedbackForm } from "./feedback-form";
import { GuestWelcome } from "./guest-welcome";
import { OrderLines } from "./order-lines";

type Props = {
  restaurant: { name: string; locality: string | null };
  table: string;
  guestName: string;
  orders: GuestOrder[];
  feedbackGiven: boolean;
  sendFeedback: (input: unknown) => Promise<{ ok: boolean; message?: string }>;
  startVisit: (prev: FormState, fd: FormData) => Promise<FormState>;
};

/** Shown the moment staff close the table: thanks, one rating, what they had. */
export function GuestGoodbye(p: Props) {
  const [again, setAgain] = useState(false);
  const had = p.orders.filter((o) => o.status !== "cancelled");
  if (again) return <GuestWelcome restaurant={p.restaurant} table={p.table} action={p.startVisit} name={p.guestName} />;

  return (
    <div className="flex min-h-dvh flex-col pb-safe">
      <Masthead name={p.restaurant.name} locality={p.restaurant.locality ?? undefined} table={p.table} />
      <main className="mx-[18px] mt-7 grid gap-6">
        <div role="status">
          <h2 className="font-display-tight text-[1.75rem] break-words">Thanks for coming, {p.guestName}</h2>
          <p className="mt-1.5 text-tone-4">Your table is closed. We hope to see you again.</p>
        </div>
        {had.length ? (
          <>
            <FeedbackForm given={p.feedbackGiven} send={p.sendFeedback} />
            <section aria-labelledby="had">
              <h3 id="had" className="font-semibold">
                What you had
              </h3>
              <OrderLines lines={had.toReversed().flatMap((o) => o.lines)} totalPaise={had.reduce((n, o) => n + o.subtotalPaise, 0)} />
            </section>
          </>
        ) : null}
        <Button size="lg" onClick={() => setAgain(true)}>
          Still here? Order again
        </Button>
      </main>
      <PoweredBy className="mt-auto pt-10 pb-4" />
    </div>
  );
}
