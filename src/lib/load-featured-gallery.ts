import { loadFeaturedGalleryEntries } from "@/persistence/gallery-repository-prisma";

/** Request-time editorial placements, using eligible public references only. */
export async function loadFeaturedGallery(now = new Date()) {
  try { return await loadFeaturedGalleryEntries(now); }
  catch { return { founder: null, daily: null, utcDate: now.toISOString().slice(0, 10) }; }
}
