import { sql } from "drizzle-orm";
import type { AnyDatabase } from "../src/db/tenant";

const rowsOf = async <T>(db: AnyDatabase, q: ReturnType<typeof sql>) => {
  const r = (await db.execute(q)) as unknown as T[] | { rows: T[] };
  return Array.isArray(r) ? [...r] : r.rows;
};
const table = (name: string) => sql.identifier(name);

/** Our tables (schema public), parents before children so foreign keys hold while copying. */
async function tablesInOrder(db: AnyDatabase): Promise<string[]> {
  const names = (await rowsOf<{ t: string }>(db, sql`select tablename as t from pg_tables where schemaname = 'public' order by 1`)).map((r) => r.t);
  const links = await rowsOf<{ child: string; parent: string }>(
    db,
    sql`select c.relname as child, p.relname as parent from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid
        where k.contype = 'f' and k.connamespace = 'public'::regnamespace and c.oid <> p.oid`,
  );
  const out: string[] = [];
  while (out.length < names.length) {
    const ready = names.filter((n) => !out.includes(n) && links.every((l) => l.child !== n || out.includes(l.parent)));
    if (!ready.length) throw new Error("Tables refer to each other in a circle; can't order the copy");
    out.push(...ready);
  }
  return out;
}

const countOf = async (db: AnyDatabase, t: string) => Number((await rowsOf<{ n: number }>(db, sql`select count(*)::int as n from ${table(t)}`))[0].n);

/**
 * Copies every row of every table into an empty, already migrated database. The source
 * is read in one snapshot and never written. The target gets all rows or none.
 */
export async function copyData(from: AnyDatabase, to: AnyDatabase): Promise<Record<string, number>> {
  const order = await tablesInOrder(from);
  return from.transaction(
    async (src) =>
      to.transaction(async (dst) => {
        for (const t of order) if (await countOf(dst as unknown as AnyDatabase, t)) throw new Error(`The new database already has rows in "${t}". Nothing was copied.`);
        const copied: Record<string, number> = {};
        for (const t of order) {
          // As text, so microsecond timestamps and JSON survive exactly.
          const [{ data }] = await rowsOf<{ data: string | null }>(src as unknown as AnyDatabase, sql`select json_agg(x)::text as data from ${table(t)} x`);
          if (data) await dst.execute(sql`insert into ${table(t)} select * from json_populate_recordset(null::${table(t)}, ${data}::json)`);
          const [a, b] = [await countOf(src as unknown as AnyDatabase, t), await countOf(dst as unknown as AnyDatabase, t)];
          if (a !== b) throw new Error(`"${t}": ${a} rows in the old database, ${b} in the new one. Nothing was copied.`);
          copied[t] = b;
        }
        return copied;
      }),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
