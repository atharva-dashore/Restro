import { user } from "@/db/schema";
import type { AnyDatabase } from "@/db/tenant";

/** Inserts a staff user row the way Better Auth would (text id). */
export async function makeUser(db: AnyDatabase, name: string) {
  const id = `u_${name.toLowerCase().replace(/\W+/g, "_")}_${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(user).values({ id, name, email: `${id}@example.test` });
  return { id, name };
}
