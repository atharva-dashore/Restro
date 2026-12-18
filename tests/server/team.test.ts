import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { AnyDatabase } from "@/db/tenant";
import { createRestaurantSchema } from "@/lib/validation/restaurant";
import { createRestaurantForUser } from "@/server/services/restaurants";
import * as team from "@/server/services/team";
import { createTestDb } from "../helpers/pglite";
import { makeUser } from "../helpers/users";

let db: AnyDatabase;
let close: () => Promise<void>;
let owner: { id: string };
let rid: string;
let other: { restaurantId: string; userId: string };

const mk = (slug: string) => createRestaurantSchema.parse({ name: "Team Place", slug, locality: "", address: "", phone: "", accentColor: "" });

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  owner = await makeUser(db, "Owner");
  const r = await createRestaurantForUser(db, owner.id, mk("team-place"));
  if (!r.ok) throw new Error("setup");
  rid = r.id;
  const o2 = await makeUser(db, "Rival");
  const r2 = await createRestaurantForUser(db, o2.id, mk("rival-place"));
  if (!r2.ok) throw new Error("setup");
  other = { restaurantId: r2.id, userId: o2.id };
});
afterAll(() => close());

describe("invitations", () => {
  it("stores only a hash; the link joins once with the invited role", async () => {
    const inv = await team.createInvite(db, { restaurantId: rid, userId: owner.id }, "staff");
    if (!inv.ok) throw new Error("invite");
    const [row] = await db.select().from(s.invitations).where(eq(s.invitations.id, inv.id));
    expect(row.tokenHash).not.toContain(inv.token);
    expect(row.tokenHash).toHaveLength(64);

    expect(await team.lookupInvite(db, inv.token)).toMatchObject({ ok: true, restaurantName: "Team Place", role: "staff" });
    const waiter = await makeUser(db, "Waiter");
    expect(await team.acceptInvite(db, waiter.id, inv.token)).toMatchObject({ ok: true, slug: "team-place" });
    const [m] = await db.select().from(s.memberships).where(eq(s.memberships.userId, waiter.id));
    expect(m).toMatchObject({ restaurantId: rid, role: "staff" });

    const second = await makeUser(db, "Second");
    expect(await team.acceptInvite(db, second.id, inv.token)).toEqual({ ok: false, reason: "used" });
  });

  it("rejects expired, revoked and unknown links", async () => {
    const a = { restaurantId: rid, userId: owner.id };
    const old = await team.createInvite(db, a, "staff", new Date(Date.now() - team.INVITE_TTL_MS - 1000));
    const rev = await team.createInvite(db, a, "manager");
    if (!old.ok || !rev.ok) throw new Error("invite");
    expect(await team.revokeInvite(db, a, rev.id)).toBe(true);
    const u = await makeUser(db, "Late");
    expect(await team.acceptInvite(db, u.id, old.token)).toEqual({ ok: false, reason: "expired" });
    expect(await team.acceptInvite(db, u.id, rev.token)).toEqual({ ok: false, reason: "revoked" });
    expect(await team.acceptInvite(db, u.id, "nope")).toEqual({ ok: false, reason: "invalid" });
  });

  it("another restaurant can't see or revoke my invites", async () => {
    const inv = await team.createInvite(db, { restaurantId: rid, userId: owner.id }, "staff");
    if (!inv.ok) throw new Error("invite");
    expect(await team.revokeInvite(db, other, inv.id)).toBe(false);
    const theirs = await team.getTeam(db, other.restaurantId);
    expect(theirs.invites.find((i) => i.id === inv.id)).toBeUndefined();
    expect(theirs.members.map((m) => m.userId)).toEqual([other.userId]);
  });
});

describe("roles", () => {
  it("protects the last owner and your own role", async () => {
    const a = { restaurantId: rid, userId: owner.id };
    const { members } = await team.getTeam(db, rid);
    const me = members.find((m) => m.userId === owner.id)!;
    expect(await team.changeRole(db, a, me.membershipId, "staff")).toEqual({ ok: false, reason: "self" });

    const staff = members.find((m) => m.role === "staff")!;
    expect(await team.changeRole(db, a, staff.membershipId, "manager")).toMatchObject({ ok: true, userId: staff.userId });

    // A second owner may not demote the only other... promote, then the first can't be removed by the last-owner rule.
    expect(await team.changeRole(db, a, staff.membershipId, "owner")).toMatchObject({ ok: true });
    const coOwner = { restaurantId: rid, userId: staff.userId };
    expect(await team.removeMember(db, coOwner, me.membershipId)).toMatchObject({ ok: true }); // two owners → one can go
    const after = await team.getTeam(db, rid);
    const last = after.members.find((m) => m.role === "owner")!;
    expect(await team.removeMember(db, coOwner, last.membershipId)).toEqual({ ok: false, reason: "self" });
  });

  it("another restaurant can't change my team", async () => {
    const { members } = await team.getTeam(db, rid);
    expect(await team.changeRole(db, other, members[0].membershipId, "staff")).toEqual({ ok: false, reason: "not_found" });
    expect(await team.removeMember(db, other, members[0].membershipId)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("losing access", () => {
  it("cancels the open invites of someone who is removed or no longer an owner", async () => {
    const second = await makeUser(db, "Second Owner");
    const join = await team.createInvite(db, { restaurantId: rid, userId: owner.id }, "owner");
    if (!join.ok) throw new Error("invite");
    await team.acceptInvite(db, second.id, join.token);
    const backdoor = await team.createInvite(db, { restaurantId: rid, userId: second.id }, "owner");
    const mine = await team.createInvite(db, { restaurantId: rid, userId: owner.id }, "staff");
    if (!backdoor.ok || !mine.ok) throw new Error("invite");

    const [m] = await db.select().from(s.memberships).where(eq(s.memberships.userId, second.id));
    expect(await team.changeRole(db, { restaurantId: rid, userId: owner.id }, m.id, "staff")).toMatchObject({ ok: true });
    expect(await team.acceptInvite(db, second.id, backdoor.token)).toEqual({ ok: false, reason: "revoked" });
    expect(await team.lookupInvite(db, mine.token)).toMatchObject({ ok: true });
  });
});
