"use server";

import { redirect } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { systemDb } from "@/db/client";
import type { FormState } from "@/lib/validation/restaurant";
import * as team from "@/server/services/team";
import { authorize, requireUser } from "@/server/session";
import { dropMember } from "@/server/live/hub";
import { sectionChanged } from "@/server/live/sections";
import { teamTag } from "@/server/tags";
import { env } from "@/lib/env";

const roleSchema = z.enum(["owner", "manager", "staff"]);
const uuid = z.uuid();
const DENIED = "Only owners can manage the team.";

async function ownerOf(slug: string) {
  const ctx = await authorize(slug, "team.manage");
  return ctx ? { restaurantId: ctx.restaurant.id, userId: ctx.user.id } : null;
}

export type InviteState = FormState & { link?: string; role?: string };

/** Returns the invite link once; it can't be shown again (only its hash is kept). */
export async function createInviteAction(slug: string, _prev: InviteState, fd: FormData): Promise<InviteState> {
  const a = await ownerOf(slug);
  if (!a) return { message: DENIED };
  const role = roleSchema.safeParse(fd.get("role"));
  if (!role.success) return { message: "Pick a role." };
  const r = await team.createInvite(systemDb, a, role.data);
  if (!r.ok) return { message: `You have ${team.MAX_OPEN_INVITES} open invites. Revoke some first.` };
  await sectionChanged("team", a.restaurantId);
  refresh();
  return { ok: true, link: new URL(`/invite/${r.token}`, env.APP_URL).toString(), role: role.data };
}

export async function revokeInviteAction(slug: string, id: string) {
  const a = await ownerOf(slug);
  if (!a || !uuid.safeParse(id).success) return;
  await team.revokeInvite(systemDb, a, id);
  await sectionChanged("team", a.restaurantId);
  refresh();
}

const REASON = { self: "You can't change your own role.", last_owner: "A restaurant needs at least one owner.", not_found: "That person is no longer on the team." } as const;

export async function changeRoleAction(slug: string, membershipId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const a = await ownerOf(slug);
  if (!a) return { message: DENIED };
  const role = roleSchema.safeParse(fd.get("role"));
  if (!role.success || !uuid.safeParse(membershipId).success) return { message: "Pick a role." };
  const r = await team.changeRole(systemDb, a, membershipId, role.data);
  if (!r.ok) return { message: REASON[r.reason] };
  await dropMember(a.restaurantId, r.userId); // their screens reconnect and learn the new role
  await sectionChanged("team", a.restaurantId);
  refresh();
  return { ok: true, message: "Role updated." };
}

export async function removeMemberAction(slug: string, membershipId: string) {
  const a = await ownerOf(slug);
  if (!a || !uuid.safeParse(membershipId).success) return;
  const r = await team.removeMember(systemDb, a, membershipId);
  if (r.ok) await dropMember(a.restaurantId, r.userId); // their open board stops now
  updateTag(teamTag(a.restaurantId));
  await sectionChanged("team", a.restaurantId);
  refresh();
}

/** Invitee side: signed in → join → into the restaurant's dashboard. */
export async function acceptInviteAction(token: string) {
  const user = await requireUser(`/invite/${token}`);
  const r = await team.acceptInvite(systemDb, user.id, token);
  if (!r.ok) redirect(`/invite/${encodeURIComponent(token)}`);
  updateTag(teamTag(r.restaurantId));
  await sectionChanged("team", r.restaurantId);
  redirect(`/dashboard/${r.slug}`);
}
