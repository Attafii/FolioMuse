import { redirect } from "next/navigation";
import { loadPublicGalleryPage } from "@/lib/load-public-gallery";

// Query at request time; do not read the gallery database during a build.
export const dynamic = "force-dynamic";

export default async function RandomPage() {
  const result = await loadPublicGalleryPage({
    q: "", sort: "newest", page: 1, pageSize: 100,
  }).catch(() => null);
  if (!result?.items.length) redirect("/browse");
  const item = result.items[Math.floor(Math.random() * result.items.length)];
  redirect("/gallery/" + encodeURIComponent(item.id));
}
