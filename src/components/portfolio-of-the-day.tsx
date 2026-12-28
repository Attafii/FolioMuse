import { GalleryCard } from "@/components/gallery-card";
import { Sparkles } from "lucide-react";
import type { GalleryItemSummary } from "@/domain/curation/types";

export function PortfolioOfTheDay({ selected, utcDate }: { selected: GalleryItemSummary | null; utcDate: string }) {
  if (!selected) return null;
  return (
    <section aria-labelledby="potd-heading" data-testid="portfolio-of-the-day" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground"><Sparkles className="size-4 text-amber-500" aria-hidden/> Daily rotation · {utcDate} UTC</div>
      <h2 id="potd-heading" className="font-display text-xl font-semibold tracking-tight">Portfolio of the Day</h2>
      <p className="text-sm text-muted-foreground">A different eligible reference selected on the UTC daily cycle.</p>
      <GalleryCard item={selected}/>
    </section>
  );
}
