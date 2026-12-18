import "server-only";
import { and, asc, count, desc, eq, gt, isNull } from "drizzle-orm";
import { invitations, memberships, restaurants, user } from "@/db/schema";
import { runInTenant, type AnyDatabase, type TenantTx } from "@/db/tenant";
import type { Role } from "@/lib/permissions";
import { hashToken, newToken } from "@/lib/tokens";
import { audit } from "@/server/audit";

type Actor = { restaurantId: string; userId: string };

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_OPEN_INVITES = 20;

export type TeamMember = { membershipId: string; userId: string; name: string; email: string; role: Role; since: Date };
export type OpenInvite = { id: string; role: Role; expiresAt: Date; createdAt: Date };

export async function getTeam(db: AnyDatabase, restaurantId: string, now = new Date()) {
  return runInTenant(db, restaurantId, async (tx) => {
    const [members, invites] = await Promise.all([
      tx
        .select({ membershipId: memberships.id, userId: user.id, name: user.name, email: user.email, role: memberships.role, since: memberships.createdAt })
        .from(memberships)
        .innerJoin(user, eq(user.id, memberships.userId))
        .orderBy(asc(memberships.createdAt)),
      tx
        .select({ id: invitations.id, role: invitations.role, expiresAt: invitations.expiresAt, createdAt: invitations.createdAt })
        .from(invitations)
        .where(and(isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, now)))
        .orderBy(desc(invitations.createdAt)),
    ]);
    return { members: members as TeamMember[], invites: invites as OpenInvite[] };
  });
}

/** Creates a single-use invite and returns the raw token once (only its hash is stored). */
export async function createInvite(db: AnyDatabase, a: Actor, role: Role, now = new Date()) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const [{ n }] = await tx
      .select({ n: count() })
      .from(invitations)
      .where(and(isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, now)));
    if (n >= MAX_OPEN_INVITES) return { ok: false as const, reason: "limit" as const };
    const token = newToken(24);
    const [row] = await tx
      .insert(invitations)
      .values({ restaurantId: a.restaurantId, role, tokenHash: hashToken(token), createdBy: a.userId, expiresAt: new Date(now.getTime() + INVITE_TTL_MS) })
      .returning({ id: invitations.id });
    await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "team.invite", entity: "invitation", entityId: row.id, meta: { role } });
    return { ok: true as const, token, id: row.id };
  });
}

export async function revokeInvite(db: AnyDatabase, a: Actor, id: string, now = new Date()) {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const rows = await tx
      .update(invitations)
      .set({ revokedAt: now })
      .where(and(eq(invitations.id, id), isNull(invitations.acceptedAt), isNull(invitations.revokedAt)))
      .returning({ id: invitations.id });
    if (rows.length) await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "team.invite_revoke", entity: "invitation", entityId: id });
    return rows.length > 0;
  });
}

type MemberChange = { ok: true } | { ok: false; reason: "not_found" | "self" | "last_owner" };

async function guardMember(tx: TenantTx, a: Actor, membershipId: string, losesOwner: boolean): Promise<Extract<MemberChange, { ok: false }> | { ok: true; role: Role; userId: string }> {
  // Locks the owners first: two owners removing each other at the same moment must not leave none.
  const owners = await tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.role, "owner")).orderBy(memberships.id).for("update");
  const [m] = await tx.select({ role: memberships.role, userId: memberships.userId }).from(memberships).where(eq(memberships.id, membershipId));
  if (!m) return { ok: false, reason: "not_found" };
  if (m.userId === a.userId) return { ok: false, reason: "self" };
  if (m.role === "owner" && losesOwner && owners.length <= 1) return { ok: false, reason: "last_owner" };
  return { ok: true, ...m };
}

/** Links a person made stop working when they lose the right to invite, so they can't let themselves back in. */
const cancelInvitesBy = (tx: TenantTx, userId: string) =>
  tx
    .update(invitations)
    .set({ revokedAt: new Date() })
    .where(and(eq(invitations.createdBy, userId), isNull(invitations.acceptedAt), isNull(invitations.revokedAt)));

/** Owners change others' roles. Never your own, never removing the last owner. */
type Changed = { ok: true; userId: string } | Extract<MemberChange, { ok: false }>;

export async function changeRole(db: AnyDatabase, a: Actor, membershipId: string, role: Role): Promise<Changed> {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const g = await guardMember(tx, a, membershipId, role !== "owner");
    if (!g.ok) return g;
    await tx.update(memberships).set({ role }).where(eq(memberships.id, membershipId));
    if (role !== "owner") await cancelInvitesBy(tx, g.userId);
    await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "team.role_change", entity: "membership", entityId: membershipId, meta: { role } });
    return { ok: true, userId: g.userId };
  });
}

export async function removeMember(db: AnyDatabase, a: Actor, membershipId: string): Promise<Changed> {
  return runInTenant(db, a.restaurantId, async (tx) => {
    const g = await guardMember(tx, a, membershipId, true);
    if (!g.ok) return g;
    await tx.delete(memberships).where(eq(memberships.id, membershipId));
    await cancelInvitesBy(tx, g.userId);
    await audit(tx, { restaurantId: a.restaurantId, actorUserId: a.userId, action: "team.remove", entity: "membership", entityId: membershipId });
    return { ok: true, userId: g.userId };
  });
}

export type InviteLookup =
  | { ok: true; restaurantName: string; slug: string; role: Role }
  | { ok: false; reason: "invalid" | "expired" | "used" | "revoked" };

/**
 * Resolves an invite link before anyone is a member: systemDb on the owner
 * connection (ADR-003 exception, keyed by an unguessable token hash).
 */
export async function lookupInvite(db: AnyDatabase, token: string, now = new Date()): Promise<InviteLookup> {
  const [row] = await db
    .select({ inv: invitations, restaurantName: restaurants.name, slug: restaurants.slug })
    .from(invitations)
    .innerJoin(restaurants, eq(restaurants.id, invitations.restaurantId))
    .where(eq(invitations.tokenHash, hashToken(token)))
    .limit(1);
  if (!row) return { ok: false, reason: "invalid" };
  if (row.inv.revokedAt) return { ok: false, reason: "revoked" };
  if (row.inv.acceptedAt) return { ok: false, reason: "used" };
  if (row.inv.expiresAt <= now) return { ok: false, reason: "expired" };
  return { ok: true, restaurantName: row.restaurantName, slug: row.slug, role: row.inv.role };
}

/**
 * Accepts once, atomically: the invite row is locked, so two people opening the
 * same link at once can't both join. An existing member keeps their current role.
 */
export async function acceptInvite(db: AnyDatabase, userId: string, token: string, now = new Date()): Promise<(InviteLookup & { ok: true; restaurantId: string }) | Extract<InviteLookup, { ok: false }>> {
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invitations).where(eq(invitations.tokenHash, hashToken(token))).for("update").limit(1);
    if (!inv) return { ok: false, reason: "invalid" } as const;
    if (inv.revokedAt) return { ok: false, reason: "revoked" } as const;
    if (inv.acceptedAt) return { ok: false, reason: "used" } as const;
    if (inv.expiresAt <= now) return { ok: false, reason: "expired" } as const;
    await tx.insert(memberships).values({ restaurantId: inv.restaurantId, userId, role: inv.role }).onConflictDoNothing();
    await tx.update(invitations).set({ acceptedAt: now, acceptedBy: userId }).where(eq(invitations.id, inv.id));
    await audit(tx, { restaurantId: inv.restaurantId, actorUserId: userId, action: "team.join", entity: "invitation", entityId: inv.id, meta: { role: inv.role } });
    const [r] = await tx.select({ name: restaurants.name, slug: restaurants.slug }).from(restaurants).where(eq(restaurants.id, inv.restaurantId));
    return { ok: true, restaurantId: inv.restaurantId, restaurantName: r.name, slug: r.slug, role: inv.role } as const;
  });
}
