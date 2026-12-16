import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { systemDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/form";
import { LabelFrame } from "@/components/ui/label-frame";
import { ROLE_LABEL } from "@/lib/permissions";
import { typographic } from "@/lib/text";
import { acceptInviteAction } from "@/server/actions/team";
import { lookupInvite } from "@/server/services/team";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Join a restaurant", robots: { index: false } };

const WHY = {
  invalid: "This invite link isn’t valid. Check you copied all of it.",
  expired: "This invite has expired. Ask for a new link.",
  used: "This invite has already been used. Ask for a new link if you need one.",
  revoked: "This invite was cancelled. Ask for a new link.",
} as const;

async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, session] = await Promise.all([lookupInvite(systemDb, token), getSession()]);
  if (!invite.ok) {
    return (
      <>
        <h1 className="font-display-tight text-[2rem]">Invite not available</h1>
        <p className="mt-2 text-tone-4">{WHY[invite.reason]}</p>
      </>
    );
  }
  const next = encodeURIComponent(`/invite/${token}`);
  return (
    <>
      <p className="text-sm font-semibold text-tone-4">You’re invited to join</p>
      <h1 className="font-display-tight mt-1 text-[2.25rem]">{typographic(invite.restaurantName)}</h1>
      <p className="mt-1 text-tone-4">as {ROLE_LABEL[invite.role]}</p>
      {session ? (
        <form action={acceptInviteAction.bind(null, token)} className="mt-6 grid gap-2">
          <SubmitButton pendingLabel="Joining…">Join as {session.user.name}</SubmitButton>
          <p className="text-sm text-tone-4">Not you? Sign out first, then open the link again.</p>
        </form>
      ) : (
        <div className="mt-6 grid gap-2">
          <Link href={`/sign-up?next=${next}`} className={buttonVariants({ variant: "spot", size: "lg" })}>
            Create an account to join
          </Link>
          <Link href={`/sign-in?next=${next}`} className={buttonVariants({ variant: "ghost" })}>
            I already have an account
          </Link>
        </div>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center px-5 py-10">
      <LabelFrame innerClassName="px-5 py-6 sm:px-7">
        <Suspense fallback={<p className="text-tone-4">Checking invite…</p>}>
          <Invite params={params} />
        </Suspense>
      </LabelFrame>
    </main>
  );
}
