import type { Metadata } from "next";
import { Suspense } from "react";
import { Star } from "lucide-react";
import { systemDb } from "@/db/client";
import { cn } from "@/lib/cn";
import { shortDateTime } from "@/lib/dates";
import { getFeedback } from "@/server/services/live";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Feedback" };

async function Feedback({ params }: { params: Promise<{ slug: string }> }) {
  const { restaurant } = await requireStaff((await params).slug);
  const { count, average, recent } = await getFeedback(systemDb, restaurant.id);
  const summary = `${average?.toFixed(1)} out of 5, from ${count} ${count === 1 ? "guest" : "guests"}.`;

  return (
    <>
      <h1 className="font-display-tight text-[2.25rem]">Feedback</h1>
      <p className="mt-1.5 text-tone-4">
        {count ? summary : "Guests can rate their visit when their table is closed. Ratings appear here."}
        {count > recent.length ? ` Showing the latest ${recent.length}.` : null}
      </p>
      {recent.length ? (
        <ul className="mt-6 max-w-3xl border-t border-tone-2">
          {recent.map((f) => (
            <li key={f.id} className="grid gap-x-6 gap-y-1 border-b border-tone-2 py-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <span role="img" aria-label={`${f.rating} out of 5 stars`} className="flex gap-0.5 pt-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} aria-hidden className={cn("size-4", n <= f.rating ? "fill-key text-key" : "text-tone-3")} />
                ))}
              </span>
              <div>
                {f.comment ? <p className="max-w-[65ch] break-words">{f.comment}</p> : null}
                <p className="text-sm break-words text-tone-4">
                  {f.guest} · {f.table} · {shortDateTime(f.at, restaurant.timezone)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/[slug]/feedback">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading feedback…</p>}>
      <Feedback params={params} />
    </Suspense>
  );
}
