import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/public-site";
import { listPublicSitemapEntries } from "@/persistence/gallery-repository-prisma";

export const dynamic = "force-dynamic";

const staticPaths = ["/", "/browse", "/docs", "/sections", "/mcp"];
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: SITE_URL + path,
  }));
  try {
    const entries = await listPublicSitemapEntries();
    return [...pages, ...entries.map(({ id, updatedAt }) => ({
      url: SITE_URL + "/gallery/" + encodeURIComponent(id),
      lastModified: updatedAt,
    }))];
  } catch {
    // Fail closed: don't guess or publish stale hidden detail URLs when the DB is unavailable.
    return pages;
  }
}
