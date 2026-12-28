import { beforeEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { generateMetadata as browseMetadata } from "@/app/browse/page";
import { GET as rss } from "@/app/feed.xml/route";
import { SITE_URL } from "@/lib/public-site";

const { indexEntries, galleryPage } = vi.hoisted(() => ({
  indexEntries: vi.fn(),
  galleryPage: vi.fn(),
}));
vi.mock("@/persistence/gallery-repository-prisma", () => ({ listPublicSitemapEntries: indexEntries }));
vi.mock("@/lib/load-public-gallery", () => ({ loadPublicGalleryPage: galleryPage }));

describe("public discovery surface", () => {
  beforeEach(() => vi.resetAllMocks());

  it("lists canonical public detail IDs and actual modification dates", async () => {
    const updatedAt = new Date("2026-10-15T00:00:00Z");
    indexEntries.mockResolvedValue([{ id: "accepted-example", updatedAt }]);
    const pages = await sitemap();
    expect(pages).toContainEqual({ url: SITE_URL + "/gallery/accepted-example", lastModified: updatedAt });
    expect(pages.every((entry) => entry.url.startsWith(SITE_URL + "/"))).toBe(true);
    expect(pages.some((entry) => /\/(liked|analytics|design|api|random)$/.test(entry.url))).toBe(false);
    expect(pages.find((entry) => entry.url === SITE_URL + "/")).not.toHaveProperty("lastModified");
  });

  it("fails closed without publishing fabricated detail URLs on DB failure", async () => {
    indexEntries.mockRejectedValue(new Error("synthetic unavailable"));
    expect((await sitemap()).every((entry) => !entry.url.includes("/gallery/"))).toBe(true);
  });

  it("allows rendering assets and social image while blocking private API paths", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: ["/", "/api/og"], disallow: ["/api/"] },
      sitemap: SITE_URL + "/sitemap.xml",
    });
  });

  it("indexes canonical browse pages, not duplicate filter variants", async () => {
    const first = await browseMetadata({ searchParams: Promise.resolve({}) });
    // Relative path canonical must be the browse URL, not inherited root.
    expect(first.alternates?.canonical).toBe("/browse");
  });

  it("uses canonical pagination and noindex for filtered variants", async () => {
    const page2 = await browseMetadata({ searchParams: Promise.resolve({ page: "2" }) });
    expect(page2.alternates?.canonical).toBe("/browse?page=2");
    expect(page2.robots).toMatchObject({ index: true, follow: true });
    const filtered = await browseMetadata({ searchParams: Promise.resolve({ role: "Designer" }) });
    expect(filtered.alternates?.canonical).toBe("/browse");
    expect(filtered.robots).toMatchObject({ index: false, follow: true });
  });

  it("RSS uses the shared eligible service, escapes XML and avoids stale caching", async () => {
    galleryPage.mockResolvedValue({ items: [{
      id: "accepted&item", title: "A & B <test>", creatorRole: "Designer",
      attribution: { creatorName: "Creator & Co" }, reviewedAt: null,
    }], total: 1 });
    const response = await rss();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.text();
    expect(text).toContain(SITE_URL + "/gallery/accepted%26item");
    expect(text).toContain("A &amp; B &lt;test&gt;");
    expect(text).toContain("Creator &amp; Co");
    expect(text).not.toContain("<pubDate>");
    expect(galleryPage).toHaveBeenCalledWith({ q: "", sort: "newest", page: 1, pageSize: 50 });
  });
});
