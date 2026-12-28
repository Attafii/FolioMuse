import type { GalleryItemSummary } from "@/domain/curation/types";
import { GalleryCard } from "@/components/gallery-card";
import { Star } from "lucide-react";
import { isFounderPortfolio } from "@/lib/featured-rotation";

export function FounderPick({ item }: { item: GalleryItemSummary | null }) {
  if (!item || !isFounderPortfolio(item)) return null;
  return (
    <section aria-labelledby="founder-pick-heading" data-testid="founder-pick" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card/60 p-4 sm:p-5">
      <div className="space-y-2">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Founder&apos;s pick · Permanent editorial feature</p>
        <h2 id="founder-pick-heading" className="font-display text-xl font-semibold tracking-tight">Ahmed Attafi</h2>
        <a href={item.attribution.sourceUrl} className="inline-flex text-primary underline underline-offset-4" target="_blank" rel="noopener noreferrer">attafii.dev</a>
        <div className="flex flex-wrap items-center gap-2" aria-label="Founder editorial self-assessment 5 out of 5">
          <span className="flex gap-1 text-amber-500" aria-hidden="true">{Array.from({length:5},(_,i)=><Star key={i} className="size-4 fill-amber-500" />)}</span>
          <strong className="font-mono text-sm">5/5 founder self-assessment</strong>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">Self-assessed editorial designation only, separate from gallery curation, user reviews and recommendations.</p>
      </div>
      <GalleryCard item={item}/>
    </section>
  );
}
