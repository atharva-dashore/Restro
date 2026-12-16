import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ROLE_LABEL } from "@/lib/permissions";
import { listMyRestaurants, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Your restaurants" };

/** Entry point after sign-in: none → onboarding, one → straight in, several → choose. */
async function Chooser() {
  const user = await requireUser("/dashboard");
  const mine = await listMyRestaurants(user.id);
  if (mine.length === 0) redirect("/onboarding");
  if (mine.length === 1) redirect(`/dashboard/${mine[0].slug}`);
  return (
    <>
      <h1 className="font-display-tight text-[2.5rem]">Your restaurants</h1>
      <ul className="mt-6 border-t border-tone-2">
        {mine.map((r) => (
          <li key={r.id} className="border-b border-tone-2">
            <Link href={`/dashboard/${r.slug}`} className="flex items-center justify-between gap-4 py-4 hover:bg-tone-1">
              <span>
                <span className="block text-lg font-semibold">{r.name}</span>
                <span className="text-sm text-tone-4">{ROLE_LABEL[r.role]}</span>
              </span>
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/onboarding" className="mt-6 inline-block font-semibold underline">
        Add another restaurant
      </Link>
    </>
  );
}

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-xl px-5 py-10">
      <Suspense fallback={<p className="text-tone-4">Loading…</p>}>
        <Chooser />
      </Suspense>
    </main>
  );
}
