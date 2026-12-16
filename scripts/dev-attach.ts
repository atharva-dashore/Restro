/**
 * Dev-only smoke helper: gives a signed-up test user a restaurant without the UI.
 * Usage: tsx scripts/dev-attach.ts <email> <slug> <name>   |   tsx scripts/dev-attach.ts --cleanup <email>
 */
import postgres from "postgres";
import { toolingDbUrl } from "./db-url";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production");
  const sql = postgres(toolingDbUrl(), { max: 1 });
  try {
    if (process.argv[2] === "--cleanup") {
      const email = process.argv[3];
      const rs = await sql`delete from restaurants where id in (select restaurant_id from memberships m join "user" u on u.id = m.user_id where u.email = ${email}) returning slug`;
      await sql`delete from "user" where email = ${email}`;
      console.log("removed", rs.map((r) => r.slug), "and user");
      return;
    }
    const [email, slug, name] = process.argv.slice(2);
    const [u] = await sql`select id from "user" where email = ${email}`;
    const [r] = await sql`insert into restaurants (slug, name, locality, accent_color) values (${slug}, ${name}, 'Civil Lines, Raipur', '#7A1F2B') returning id`;
    await sql`insert into memberships (restaurant_id, user_id, role) values (${r.id}, ${u.id}, 'owner')`;
    console.log("attached", slug);
  } finally {
    await sql.end();
  }
}
main();
