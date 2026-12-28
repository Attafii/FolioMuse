import type { Metadata } from "next";
import { Suspense } from "react";

import { BrowseExplorer } from "@/components/browse/browse-explorer";
import { BrowseSkeleton } from "@/components/browse/browse-states";
import { parseBrowseParams } from "@/lib/browse/browse-params";
import { countActiveFilterGroups } from "@/lib/browse/browse-types";
import { loadPublicGalleryPage } from "@/lib/load-public-gallery";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const state = parseBrowseParams(await searchParams);
  const filtered = countActiveFilterGroups(state) > 0;
  // Canonical page links remain crawlable; avoid duplicate filter/sort variants.
  const canonical = state.page > 1 && !filtered ? "/browse?page=" + state.page : "/browse";
  return {
    title: "Browse portfolios",
    description: "Explore attributed portfolio references by profession, style, quality and consent.",
    alternates: { canonical },
    robots: { index: !filtered, follow: true },
    openGraph: { title: "Browse portfolios | FolioMuse", description: "Explore attributed portfolio references by profession, style, quality and consent.", url: canonical, images: [{ url: "/api/og", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: "Browse portfolios | FolioMuse", description: "Explore attributed portfolio references by profession, style, quality and consent.", images: ["/api/og"] },
  };
}

export default async function BrowsePage({ searchParams }: Props) {
  const state = parseBrowseParams(await searchParams);
  const pageSize = 12;
  // Server-render the real first result page (and share the same URL-backed query
  // with the client). No JS needed to discover portfolio links or pagination.
  const initialPage = await loadPublicGalleryPage({
    q: state.q, role: state.roles, style: state.styles,
    quality: state.quality, consent: state.consent, sort: state.sort,
    page: state.page, pageSize,
  }).then(({ items, total }) => ({ items, total, page: state.page, pageSize }))
    .catch(() => undefined);
  return (
    <Suspense fallback={<BrowseSkeleton />}>
      {!initialPage&&<p role="status" className="mx-auto max-w-5xl px-5 pt-5 text-sm text-muted-foreground">Gallery data could not be loaded on the server. Try again in a moment.</p>}
      <BrowseExplorer initialState={state} initialPage={initialPage} />
    </Suspense>
  );
}
