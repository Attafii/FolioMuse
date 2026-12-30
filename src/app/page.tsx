import type { Metadata } from "next";
import { SITE_TITLE, SITE_DESCRIPTION } from "@/lib/public-site";
import { homeStructuredData, safeStructuredData } from "@/lib/public-seo";
import { PortfolioResearchGuide } from "@/components/portfolio-research-guide";

import { BentoFeatures } from "@/components/bento-features";
import { EditorialCollections } from "@/components/editorial-collections";
import { FeaturedShowcase } from "@/components/featured-showcase";
import { FinalCta } from "@/components/final-cta";
import { Footer } from "@/components/footer";
import { HowItWorks } from "@/components/how-it-works";
import { McpExample } from "@/components/mcp-example";
import { NewNotable } from "@/components/new-notable";
import { NewsletterForm } from "@/components/newsletter-form";
import { FounderPick } from "@/components/founder-pick";
import { loadPublicGalleryPage } from "@/lib/load-public-gallery";
import { loadFeaturedGallery } from "@/lib/load-featured-gallery";
import { PortfolioOfTheDay } from "@/components/portfolio-of-the-day";
import { RoleExplorer } from "@/components/role-explorer";
import { SearchHero } from "@/components/search-hero";
import { SectionHeader } from "@/components/section-header";
import { WhyPortfoliosMatter } from "@/components/why-portfolios-matter";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  // Public URL-prefix ownership proof for the exact FolioMuse site.
  verification: { google: "lmWaGzrnHf8s2LzmRZqsabPplUn5Z7hIRJUrgqhRTRo" },
  openGraph: { title: SITE_TITLE, description: SITE_DESCRIPTION, siteName: "FolioMuse", url: "/", type: "website", images: [{ url: "/api/og", width: 1200, height: 630, alt: "FolioMuse portfolio inspiration gallery" }] },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: ["/api/og"] },
};

/**
 * FolioMuse homepage — redesigned with modern sections.
 *
 * PAGE-LEVEL STRUCTURE:
 *   1. HeroSection: animated headline + CTAs + stats bar
 *   2. SearchHero: centered search with autocomplete
 *   3. NewNotable: top 6 quality-ranked portfolios
 *   4. WhyPortfoliosMatter: stats about portfolio importance
 *   5. BentoFeatures: bento grid showing what FolioMuse offers
 *   6. FeaturedShowcase: top 3 L3/L4 portfolios in spotlight
 *   7. RoleExplorer: filter chips by profession
 *   8. HowItWorks: 4-step process explanation
 *   9. EditorialCollections: hand-picked portfolio sets
 *   10. McpExample: agent conversation demo
 *   11. NewsletterForm: email capture
 *   12. FinalCta: call-to-action before footer
 *   13. Footer: enhanced with more links
 *
 * Server component — no client hooks here (interactivity lands with the
 * section components).
 */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ founder, daily, utcDate }, initialGallery] = await Promise.all([loadFeaturedGallery(), loadPublicGalleryPage({ q: "", sort: "quality", page: 1, pageSize: 6 }).catch(() => undefined)]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeStructuredData(homeStructuredData()) }} />
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-24 pt-3 sm:gap-10 sm:pt-6 sm:px-6 lg:px-8"
      >
        {/* ── 1. Hero (animated headline + CTAs + stats) ─────────────────── */}


        {/* ── 2. Search (centered search with autocomplete) ──────────────── */}
        <SearchHero />
        <NewNotable initialPage={initialGallery ? { ...initialGallery, page: 1, pageSize: 6 } : undefined} />

        {/* ── 2.5. Portfolio of the Day (featured spotlight) ─────────────── */}
        {(founder || daily) && <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:gap-6">
          <FounderPick item={founder} />
          <PortfolioOfTheDay key={daily?.id ?? utcDate} selected={daily} utcDate={utcDate} />
        </div>}

        {/* ── 3. New & notable (top 6 quality-ranked portfolios) ─────────── */}


        {/* ── 4. Why portfolios matter (stats & social proof) ────────────── */}
        <WhyPortfoliosMatter />

        {/* ── 5. Bento features (what FolioMuse offers) ──────────────────── */}
        <BentoFeatures />

        {/* ── 6. Featured showcase (top L3/L4 portfolios) ────────────────── */}
        <FeaturedShowcase />

        {/* ── 7. Role explorer (filter by profession) ────────────────────── */}
        <RoleExplorer />

        {/* ── 8. How it works (4-step process) ───────────────────────────── */}
        <HowItWorks />

        {/* ── 9. Editorial collections (hand-picked sets) ────────────────── */}
        <EditorialCollections />

        {/* ── 10. MCP example (agent conversation demo) ──────────────────── */}
        <McpExample />
        <PortfolioResearchGuide />

        {/* ── 11. Newsletter ─────────────────────────────────────────────── */}
        <section
          aria-labelledby="newsletter-heading"
          data-testid="newsletter"
          className="flex flex-col gap-8"
        >
          <SectionHeader
            id="newsletter-heading"
            title="Stay in the loop"
            description="Occasional notes on the gallery and the agent."
          />
          <NewsletterForm />
        </section>

        {/* ── 12. Final CTA ──────────────────────────────────────────────── */}
        <FinalCta />
      </main>

      {/* ── 13. Footer ──────────────────────────────────────────────────── */}
      <Footer />
    </>
  );
}
