/** Restaurant handles appear in every guest link: /r/{slug}/t/{token}. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/; // mirrors the DB check

/** Handles that would collide with routes or read as official. */
const RESERVED = new Set([
  "admin", "api", "app", "auth", "dashboard", "design", "help", "login", "logout",
  "new", "onboarding", "r", "restro", "settings", "sign-in", "sign-up", "signin",
  "signup", "staff", "support", "www",
]);

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function slugProblem(slug: string): string | null {
  if (!SLUG_PATTERN.test(slug)) return "Use 3–40 lowercase letters, numbers or hyphens, starting and ending with a letter or number.";
  if (slug.includes("--")) return "Avoid double hyphens.";
  if (RESERVED.has(slug)) return "That web address is reserved. Try adding your area, e.g. “abc-cafe-korba”.";
  return null;
}
