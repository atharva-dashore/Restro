/**
 * Where to go after sign-in. Parsed the way a browser does, because it also reads
 * "/\evil.com" and "/<tab>/evil.com" as another site. Only paths on this site pass.
 */
export function safeNext(raw: string | null, fallback = "/dashboard"): string {
  if (!raw?.startsWith("/")) return fallback;
  const base = "http://same.invalid";
  if (!URL.canParse(raw, base)) return fallback;
  const url = new URL(raw, base);
  return url.origin === base && !url.pathname.startsWith("//") ? url.pathname + url.search + url.hash : fallback;
}
