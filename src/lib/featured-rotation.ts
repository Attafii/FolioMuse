import type { GalleryItemSummary } from "@/domain/curation/types";

export const FOUNDER_NAME = "Ahmed Attafi";
export const FOUNDER_SOURCE_URLS = [
  "https://attafii.dev", "https://attafii.dev/", "https://www.attafii.dev", "https://www.attafii.dev/",
] as const;

export function isFounderPortfolio(item: Pick<GalleryItemSummary, "attribution">) {
  const { creatorName, sourceUrl } = item.attribution;
  if (creatorName.trim().toLowerCase() !== FOUNDER_NAME.toLowerCase()) return false;
  try {
    const url = new URL(sourceUrl);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && ["attafii.dev", "www.attafii.dev"].includes(url.hostname)
      && url.pathname === "/" && !url.search && !url.hash;
  } catch { return false; }
}

/** UTC calendar rotation. Stable within a day and no repeats within a stable
 * ordered eligible set, until the entire set has cycled. Membership changes
 * can alter the next selection (review and takedown always take precedence). */
export function utcRotationIndex(date: Date, count: number): number | null {
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(date.getTime())) return null;
  const day = Math.floor(date.getTime() / 86_400_000);
  return ((day % count) + count) % count;
}
