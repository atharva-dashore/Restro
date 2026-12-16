import type { Metadata } from "next";
import { Suspense } from "react";
import { systemDb } from "@/db/client";
import { ConfirmDelete } from "@/components/staff/controls";
import { InviteForm, RoleSelect } from "@/components/staff/team-forms";
import { can, ROLE_LABEL } from "@/lib/permissions";
import * as act from "@/server/actions/team";
import { getTeam } from "@/server/services/team";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Team" };

const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

async function Team({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { restaurant, role, user } = await requireStaff(slug);
  const manage = can(role, "team.manage");
  const { members, invites } = await getTeam(systemDb, restaurant.id);

  return (
    <>
      <header className="mb-6">
        <h1 className="font-display-tight text-[2.25rem]">Team</h1>
        <p className="mt-1 text-tone-4">Everyone gets their own sign-in. {manage ? "" : "Only owners can invite or change roles."}</p>
      </header>

      <ul className="border-t border-tone-2">
        {members.map((m) => (
          <li key={m.membershipId} className="flex flex-wrap items-center justify-between gap-3 border-b border-tone-2 py-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {m.name}
                {m.userId === user.id ? <span className="font-normal text-tone-4"> (you)</span> : null}
              </p>
              <p className="truncate text-sm text-tone-4">{m.email}</p>
            </div>
            {manage && m.userId !== user.id ? (
              <div className="flex items-center gap-1">
                <RoleSelect action={act.changeRoleAction.bind(null, slug, m.membershipId)} role={m.role} name={m.name} />
                <ConfirmDelete action={act.removeMemberAction.bind(null, slug, m.membershipId)} what={m.name} detail={`Remove ${m.name} from ${restaurant.name}?`} />
              </div>
            ) : (
              <span className="text-sm font-semibold">{ROLE_LABEL[m.role]}</span>
            )}
          </li>
        ))}
      </ul>

      {manage ? (
        <section className="mt-8 grid gap-4 border-t-2 border-key pt-5" aria-labelledby="invite-h">
          <h2 id="invite-h" className="font-display-tight text-2xl">Invite someone</h2>
          <InviteForm action={act.createInviteAction.bind(null, slug)} restaurantName={restaurant.name} />
          {invites.length ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Open invites</h3>
              <ul className="border-t border-tone-2">
                {invites.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 border-b border-tone-2 py-2">
                    <span className="text-sm">
                      {ROLE_LABEL[i.role]} · created {date.format(i.createdAt)} · expires {date.format(i.expiresAt)}
                    </span>
                    <ConfirmDelete action={act.revokeInviteAction.bind(null, slug, i.id)} what="this invite" detail="Revoke this invite link?" />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/[slug]/team">) {
  return (
    <Suspense fallback={<p className="text-tone-4">Loading team…</p>}>
      <Team params={params} />
    </Suspense>
  );
}
