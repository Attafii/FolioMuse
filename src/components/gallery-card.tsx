"use client";

import { useState } from "react";
import { ExternalLink, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { CardBookmark } from "@/components/card-bookmark";
import {
  CARD_TEST_IDS,
} from "@/components/gallery-card-fixtures";
import { freshnessLabel } from "@/lib/freshness";
import { roleChipStyle } from "@/lib/design/roles";
import type { GalleryItemSummary, QualityLevel } from "@/domain/curation/types";
import { curationRating, curationLabel } from "@/lib/curation-rating";

/**
 * Shared editorial sample labeling (plan T9 homepage). All seeded items are
 * labeled editorial samples; kept as a title-prefix matcher so no fake/sample
 * data ever masquerades as a real, verified portfolio.
 */
export const EDITORIAL_SAMPLE_PREFIX = "Editorial Sample";

export function isEditorialSample(item: GalleryItemSummary): boolean {
  return item.title.startsWith(EDITORIAL_SAMPLE_PREFIX);
}

function QualityStars({ level }: { level: QualityLevel }) {
  const stars = curationRating(level).score;
  return (
    <div className="flex items-center gap-0.5" data-testid={CARD_TEST_IDS.quality} aria-label={curationLabel(level) + ", " + stars + " of 5 editorial curation, not user reviews"}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={`size-3.5 ${
            i < stars
              ? "fill-amber-400 text-amber-400"
              : "fill-transparent text-white/30"
          }`}
        />
      ))}
      <span className="ml-1.5 font-mono text-[11px] font-medium text-white/70">
        {curationLabel(level)} · {stars}/5 curation
      </span>
    </div>
  );
}

/**
 * Modern portfolio card with hover-reveal overlay.
 *
 * Design: Full-bleed preview image by default. On hover (desktop), the image
 * blurs and a dark overlay slides up with portfolio details, actions, and
 * AI rating. Touch devices show a subtle hint at the bottom.
 *
 * Shape: 16px radius, overflow-hidden, 1px border.
 * Hover: backdrop-blur-md on image, overlay with staggered fade-in.
 * a11y: focus-within triggers overlay, keyboard nav preserved.
 */
export function GalleryCard({ item }: { item: GalleryItemSummary }) {
  const isSample = isEditorialSample(item);
  const freshness = freshnessLabel(item.reviewedAt);
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const hasMedia = Boolean(item.mediaUrl) && !imgFailed;
  return (
    <article data-testid={CARD_TEST_IDS.card} className="group/card flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-shadow hover:shadow-lg">
      <a href={`/gallery/${item.id}`} aria-label={`View details for ${item.title}`} className="relative block aspect-[16/10] w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <div data-testid={!hasMedia ? CARD_TEST_IDS.mediaFallback : undefined} className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-muted/50 to-muted" style={roleChipStyle(item.creatorRole)}>
          <span aria-hidden className="font-display text-6xl font-bold opacity-30">{item.attribution.creatorName.charAt(0).toUpperCase()}</span>
          <span className="text-xs font-medium text-muted-foreground">{item.creatorRole} · {hasMedia ? "Portfolio preview" : "Preview unavailable"}</span>
        </div>
        {hasMedia && item.mediaUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote catalog image URLs
          <img data-testid={CARD_TEST_IDS.media} src={item.mediaUrl} alt={`${item.title} — portfolio by ${item.attribution.creatorName}`} width={640} height={400} loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={() => setImgLoaded(true)} onError={() => setImgFailed(true)} ref={node => { if (node?.complete) { if (node.naturalWidth > 0) setImgLoaded(true); else setImgFailed(true); } }} className={`relative h-full w-full object-cover text-transparent text-[0px] transition-transform duration-300 group-hover/card:scale-[1.02] motion-reduce:transform-none ${imgLoaded ? "" : "opacity-0"}`} />
        ) : null}
        <div className="absolute left-3 top-3 rounded-full bg-black/80 px-2.5 py-1"><QualityStars level={item.qualityLevel} /></div>
      </a>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 data-testid={CARD_TEST_IDS.title} className="line-clamp-2 font-display text-base font-semibold tracking-tight">{item.title}</h3>
          <p data-testid={CARD_TEST_IDS.creator} className="mt-1 truncate text-xs text-muted-foreground">{item.attribution.creatorName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge data-testid={CARD_TEST_IDS.role} variant="secondary">{item.creatorRole}</Badge>
          {item.stackTags.slice(0,2).map(tag => <Badge key={tag} data-testid={CARD_TEST_IDS.stack} variant="outline" className="text-xs">{tag}</Badge>)}
          {isSample && <Badge variant="outline" data-testid={CARD_TEST_IDS.sample}>Sample</Badge>}
          {freshness && <span data-testid={CARD_TEST_IDS.freshness} className="text-xs text-muted-foreground">{freshness}</span>}
        </div>
        <div className="mt-auto grid grid-cols-3 gap-1.5 border-t border-border pt-3">
          <a href={`/gallery/${item.id}`} data-testid="card-detail-link" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-foreground px-2 text-xs font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Details</a>
          <CardBookmark itemId={item.id} />
          <a href={item.attribution.sourceUrl} target="_blank" rel="noopener noreferrer" data-testid={CARD_TEST_IDS.source} aria-label={`Visit ${item.title} (opens in new tab)`} className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-border px-2 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ExternalLink className="size-3.5" aria-hidden/> Visit</a>
        </div>
      </div>
    </article>
  );
}
