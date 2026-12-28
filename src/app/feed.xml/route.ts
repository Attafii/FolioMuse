import { loadPublicGalleryPage } from "@/lib/load-public-gallery";
import { SITE_URL, SITE_TITLE, SITE_DESCRIPTION } from "@/lib/public-site";

export const dynamic = "force-dynamic";

function xml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  })[char] ?? char);
}

export async function GET(): Promise<Response> {
  try {
    const { items } = await loadPublicGalleryPage({ q: "", sort: "newest", page: 1, pageSize: 50 });
    const rssItems = items.map((item) => {
      const link = SITE_URL + "/gallery/" + encodeURIComponent(item.id);
      return `<item><title>${xml(item.title)}</title><link>${xml(link)}</link><description>${xml("Portfolio reference by " + item.attribution.creatorName + ", " + item.creatorRole)}</description>${item.reviewedAt ? "<pubDate>" + new Date(item.reviewedAt).toUTCString() + "</pubDate>" : ""}<guid isPermaLink="true">${xml(link)}</guid></item>`;
    }).join("");
    const rss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${xml(SITE_TITLE)}</title><link>${SITE_URL}</link><description>${xml(SITE_DESCRIPTION)}</description><language>en</language><atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>${rssItems}</channel></rss>`;
    return new Response(rss, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" } });
  } catch {
    return new Response("Feed unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
