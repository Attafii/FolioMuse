import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SITE_URL } from "@/lib/public-site";
import { safeStructuredData, websiteId } from "@/lib/public-seo";

import { loadPortfolioDetail } from "@/lib/load-portfolio-detail";
import { PortfolioDetailView } from "@/components/portfolio-detail/portfolio-detail-view";
import { Breadcrumbs } from "@/components/breadcrumbs";

/**
 * /gallery/[id] - attribution-safe portfolio reference page (ADR-0007).
 *
 * Next 16: `params` is a Promise and MUST be awaited. The loader is wrapped
 * in React `cache()` so generateMetadata and the page share one DB read.
 * Hidden/unknown records call notFound() -> 404 + noindex.
 */

const getDetail = cache(async (id: string) => { try { return {detail:await loadPortfolioDetail(id),unavailable:false}; } catch { return {detail:null,unavailable:true}; } });

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const {detail, unavailable} = await getDetail(id);
  if (unavailable || !detail) {
    // Never call notFound() here: metadata resolution renders the not-found
    // UI but does not set the HTTP 404 status. Return noindex metadata and
    // let the page's notFound() produce the real 404.
    return { robots: { index: false, follow: false } };
  }

  const ogParams = new URLSearchParams({
    title: detail.title,
    creator: detail.attribution.creatorName,
    role: detail.creatorRole,
  });

  const canonical = "/gallery/" + encodeURIComponent(id);
  const title = /portfolio/i.test(detail.title) ? `${detail.title} - ${detail.creatorRole}` : `${detail.title} - ${detail.creatorRole} portfolio`;
  const tags = [...new Set([...detail.styleTags.slice(0, 2), ...detail.stackTags.slice(0, 2)])].filter(Boolean).join(", ");
  const description = `Portfolio reference by ${detail.attribution.creatorName} (${detail.creatorRole}).${tags ? ` Recorded tags: ${tags}.` : ""} Explore its attribution and original website on FolioMuse.`;
  return {
    title,
    alternates: { canonical },
    description,
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: canonical,
      siteName: "FolioMuse",
      title,
      description,
      images: [
        {
          url: `/api/og?${ogParams.toString()}`,
          width: 1200,
          height: 630,
          alt: detail.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/api/og?${ogParams.toString()}`],
    },
  };
}

export default async function PortfolioDetailPage({ params }: Props) {
  const { id } = await params;
  const {detail, unavailable} = await getDetail(id);
  if (unavailable) return <main className="mx-auto max-w-xl px-5 py-16 space-y-3"><h1 className="font-display text-3xl font-semibold">Portfolio temporarily unavailable</h1><p className="text-muted-foreground">The gallery could not be reached. Please try again later.</p><Link href="/browse" className="text-primary underline">Back to browse</Link></main>;
  if (!detail) {
    notFound();
  }

  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Browse", href: "/browse" },
    { label: detail.title },
  ];

  const schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: detail.title,
    description: "Portfolio reference by " + detail.attribution.creatorName + ", " + detail.creatorRole,
    url: SITE_URL + "/gallery/" + encodeURIComponent(id),
    isPartOf: { "@id": websiteId },
    about: { "@type": "Thing", name: detail.title, url: detail.attribution.sourceUrl },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeStructuredData(schema) }} />
      <div className="mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <Breadcrumbs items={breadcrumbItems} />
      </div>
      <PortfolioDetailView detail={detail} />
    </>
  );
}
