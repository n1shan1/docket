import type { MetadataRoute } from "next";

/** Only the landing page is for search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/$", disallow: ["/api/", "/demo", "/pipeline", "/leads/", "/enquire/", "/visit/", "/reviews", "/review/", "/r/"] } };
}
