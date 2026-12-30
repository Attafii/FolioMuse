import type { Metadata } from "next";
import { cache, Suspense } from "react";

import { BrowseExplorer } from "@/components/browse/browse-explorer";
import { BrowseSkeleton } from "@/components/browse/browse-states";
import { parseBrowseParams, serializeBrowseState } from "@/lib/browse/browse-params";
import { countActiveFilterGroups } from "@/lib/browse/browse-types";
import { loadPublicGalleryPage } from "@/lib/load-public-gallery";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const pageSize = 12;
// Share one request-scoped public gallery query between metadata and rendered results.
const getBrowsePage = cache(async (serialized: string) => {
  const state = parseBrowseParams(new URLSearchParams(serialized));
  try {
    const { items, total } = await loadPublicGalleryPage({ q: state.q, role: state.roles, style: state.styles,
      quality: state.quality, consent: state.consent, sort: state.sort,
      page: state.page, pageSize,
    });
    return { items, total, page: state.page, pageSize };
  } catch { return undefined; }
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const state = parseBrowseParams(await searchParams);
  const filtered = countActiveFilterGroups(state) > 0;
  // Index only actual, unfiltered pages. Unavailable or empty results fail closed.
  const data = !filtered ? await getBrowsePage(serializeBrowseState(state).toString()) : undefined;
  const populated = Boolean(data && data.items.length > 0 && (state.page - 1) * pageSize < data.total);
  const canonical = state.page > 1 && !filtered && populated ? "/browse?page=" + state.page : "/browse";
  const title = state.page > 1 && !filtered && populated ? `Browse portfolios - Page ${state.page}` : "Browse portfolios";
  const description = "Browse attributed portfolio examples by role, design style, technology and recorded editorial eligibility.";
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: !filtered && populated, follow: true },
    openGraph: { title: `${title} | FolioMuse`, siteName: "FolioMuse", description, url: canonical, images: [{ url: "/api/og", width: 1200, height: 630, alt: "FolioMuse portfolio inspiration gallery" }] },
    twitter: { card: "summary_large_image", title: `${title} | FolioMuse`, description, images: ["/api/og"] },
  };
}

export default async function BrowsePage({ searchParams }: Props) {
  const state = parseBrowseParams(await searchParams);
  // Server-render actual eligible results, shared with metadata. No client JS required for links.
  const initialPage = await getBrowsePage(serializeBrowseState(state).toString());
  return (
    <Suspense fallback={<BrowseSkeleton />}>
      {!initialPage&&<p role="status" className="mx-auto max-w-5xl px-5 pt-5 text-sm text-muted-foreground">Gallery data could not be loaded on the server. Try again in a moment.</p>}
      <BrowseExplorer initialState={state} initialPage={initialPage} />
    </Suspense>
  );
}
