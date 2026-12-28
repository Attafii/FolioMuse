import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/public-site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Public content and rendering assets may be crawled. Search and training
    // crawlers inherit the existing public allowance; no special AI ranking markup.
    rules: {
      userAgent: "*",
      allow: ["/", "/api/og"],
      disallow: ["/api/"],
    },
    sitemap: SITE_URL + "/sitemap.xml",
  };
}
