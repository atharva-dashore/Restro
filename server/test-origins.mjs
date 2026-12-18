/**
 * Trying the site on a phone through VS Code's port forwarding. That tunnel tells us the
 * visitor is on https://….devtunnels.ms but rewrites the browser's Origin to localhost, so
 * checks that compare the two refuse every button. While testing, localhost is therefore
 * accepted as an origin. On a real domain this is empty and the checks stay strict.
 */
export function testOrigins(env = process.env) {
  const host = URL.canParse(env.APP_URL ?? "") ? new URL(/** @type {string} */ (env.APP_URL)).hostname : "localhost";
  const testing = env.NODE_ENV === "development" || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".devtunnels.ms");
  return testing ? [`http://localhost:${env.PORT || 3000}`] : [];
}
