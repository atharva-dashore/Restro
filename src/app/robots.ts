import type { MetadataRoute } from "next";

/** Only the home page is for search engines. Not a lock: private pages check sign-in themselves. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/$", disallow: "/" } };
}
