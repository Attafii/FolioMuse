"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, X, ExternalLink, Shuffle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGalleryFacets, useGalleryQuery } from "@/hooks/use-gallery-query";
import { useTelemetry } from "@/hooks/use-telemetry";
import type { GalleryItemSummary } from "@/domain/curation/types";

/**
 * Hero + direct search (plan T8).
 *
 * - One <h1> with the value proposition (tightened from layout metadata).
 * - Client-side filter over summaries fetched via useGallerySummaries:
 *   case-insensitive substring match on title / creatorRole / styleTags.
 * - Empty query shows all items. No-results shows "No portfolios match" + reset.
 * - Keyboard: Tab reaches the input, ArrowUp/ArrowDown navigate the result
 *   list, Enter opens the highlighted result, Escape closes the panel.
 * - Loading shows real skeleton cards; error shows a retry action.
 * - No autocomplete library, no debounce lib, no ranking (zero deps).
 * - Telemetry (plan T17): on submit/Enter each surfaced result gets an
 *   IMPRESSION (payload carries the query — a pattern signal); opening a
 *   result (Enter on highlighted / click) fires OPEN. Privacy: hashed
 *   subject key, no page-view events (ADR-0004 non-metrics).
 */

const RECENT_KEY = "foliomuse-recent-searches";
const MAX_RECENT = 5;

function getRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
  } catch {
    return [];
  }
}

function addRecentSearch(query: string) {
  const recent = getRecentSearches().filter((q) => q !== query);
  recent.unshift(query);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
}

function ResultCard({
  item,
  active,
  onMouseEnter,
  onOpen,
}: {
  item: GalleryItemSummary;
  active: boolean;
  onMouseEnter: () => void;
  onOpen: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
    <Link
      href={`/gallery/${item.id}`}
      onMouseEnter={onMouseEnter}
      onClick={onOpen}
      className={`flex min-w-0 flex-1 flex-col gap-2 rounded-md border p-3 transition-colors ${
        active
          ? "border-ring bg-accent"
          : "border-border bg-card hover:border-ring/60"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-display font-medium text-card-foreground">
          {item.title}
        </span>
        <span className="shrink-0 font-mono text-xs text-muted-foreground">
          {item.creatorRole}
        </span>
      </div>
      {item.styleTags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {item.styleTags.slice(0, 4).map((tag) => (
            <Badge key={tag} variant="secondary" className="font-mono text-xs">
              {tag}
            </Badge>
          ))}
        </div>
      ) : null}
    </Link>
    <a href={item.attribution.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${item.title} (new tab)`} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-xs hover:bg-muted"><ExternalLink className="size-4" aria-hidden/> Visit</a>
    </div>
  );
}

function SkeletonCards() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-24 animate-pulse rounded-md border border-border bg-muted/60"
        />
      ))}
    </div>
  );
}

export function SearchHero() {
  const router = useRouter();
  const { impression, open } = useTelemetry();
  const [query, setQuery] = useState("");
  // Debounced commit â†’ server-side search (300 ms, plain setTimeout).
  const [committedQ, setCommittedQ] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  function commitSearch(value: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setCommittedQ(value.trim());
    }, 300);
  }

  // Server executes the search; the client receives one small page.
  const { items, total, loading, error, refetch } = useGalleryQuery({
    q: committedQ || undefined,
    pageSize: 8,
  });
  const { facets } = useGalleryFacets();

  const results = items;
  const hasResults = results.length > 0;
  const showPanel =
    panelOpen && !loading && !error && (query.trim() !== "" || total > 0);

  // Telemetry (plan T17): search_submit â†’ IMPRESSION per surfaced result.
  // Query string is a pattern signal (allowed per ADR-0004); per-interaction
  // idempotency key so every submit records. Never blocks UI (fire-and-forget).
  function reportSubmit() {
    const q = query.trim();
    if (!q) return;
    addRecentSearch(q);
    for (const result of results) {
      impression(result.id, { source: "search", query: q });
    }
  }

  // OPEN on result open (keyboard Enter on highlighted result).
  function reportOpen(item: GalleryItemSummary) {
    const q = query.trim();
    open(item.id, q ? { source: "search", query: q } : { source: "search" });
  }

  function openPanel() {
    setPanelOpen(true);
    setActiveIndex(-1);
  }

  function closePanel() {
    setPanelOpen(false);
    setActiveIndex(-1);
  }

  function reset() {
    setQuery("");
    setCommittedQ("");
    setActiveIndex(-1);
    openPanel();
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      // preventDefault stops the native type="search" clear behavior,
      // which would fire onChange -> openPanel() and reopen the panel.
      e.preventDefault();
      closePanel();
      return;
    }
    if (!showPanel) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setPanelOpen(true);
      setActiveIndex((i) => (i + 1) % Math.max(results.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) =>
        i <= 0 ? Math.max(results.length - 1, 0) : i - 1,
      );
    } else if (e.key === "Enter" && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      const target = results[activeIndex];
      reportOpen(target);
      router.push(`/gallery/${target.id}`);
      closePanel();
    }
  }

  function handleResultMouseEnter(index: number) {
    setActiveIndex(index);
  }

  return (
    <section
      aria-labelledby="masthead-heading"
      data-testid="masthead"
      className="relative flex flex-col items-center gap-4 py-4 text-center sm:gap-5 sm:py-8 lg:py-10"
    >
      {/* Site-wide backdrop (grid + shader aurora) is mounted in layout —
          this hero just centers over it like the reference designs. */}
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
        <p className="rounded-full border border-border/60 bg-card/50 px-4 py-2 font-mono text-xs text-muted-foreground">Portfolio inspiration · Editorial curation</p>
        <h1
          id="masthead-heading"
          className="font-display text-3xl font-semibold tracking-tighter sm:text-5xl lg:text-6xl"
        >
          FolioMuse: portfolio inspiration{" "}
          <span className="text-gradient">for work that is your own.</span>
        </h1>
        <p className="max-w-[65ch] text-base leading-relaxed sm:text-lg text-muted-foreground">
          Explore real portfolio references for designers and developers by role, style or technology. Study the ideas, then create your own original work.
        </p>
        {facets ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">
              {(facets.total ?? facets.roles.reduce((sum, r) => sum + r.count, 0)).toLocaleString()}
            </span>
            portfolios
            <span aria-hidden className="text-border">·</span>
            <span className="font-semibold text-foreground">{facets.roles.length}</span>
            professions
            <span aria-hidden className="text-border">·</span>
            <span className="font-semibold text-foreground">
              {facets.styles.length.toLocaleString()}
            </span>
            styles
          </p>
        ) : null}
      </div>

      {/* â”€â”€ Search â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="relative flex w-full max-w-2xl flex-col items-center gap-2">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            reportSubmit();
            const q = query.trim();
            if (q) {
              router.push(`/browse?q=${encodeURIComponent(q)}`);
            } else {
              router.push("/browse");
            }
          }}
          className="flex w-full items-center gap-2 rounded-xl border border-input bg-card px-3 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30"
        >
          <Search aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
          <label htmlFor="search-input" className="sr-only">
            Search portfolios
          </label>
          <input
            ref={inputRef}
            id="search-input"
            data-testid="search-input"
            type="search"
            role="combobox"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search by role, tag, or title"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              commitSearch(e.target.value);
              openPanel();
              setActiveIndex(-1);
            }}
            onFocus={openPanel}
            onKeyDown={handleKeyDown}
            aria-expanded={showPanel}
            aria-controls="search-results"
            aria-activedescendant={
              activeIndex >= 0 ? `result-${results[activeIndex]?.id}` : undefined
            }
            className="h-12 w-full bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={reset}
              aria-label="Clear search"
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          ) : null}
          <button type="submit" className="min-h-11 shrink-0 rounded-lg bg-foreground px-4 text-sm font-semibold text-background">Search</button>
        </form>
        <div className="flex flex-wrap justify-center gap-2 text-sm">
          <Link className="inline-flex min-h-11 items-center rounded-full border border-border px-4 hover:bg-muted" href="/browse">Explore all portfolios</Link>
          <Link className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 hover:bg-muted" href="/random"><Shuffle aria-hidden className="size-4"/> Surprise me</Link>
        </div>

        {/* â”€â”€ Loading skeletons â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {panelOpen && loading ? (
          <div
            id="search-results"
            data-testid="search-results"
            className="flex flex-col gap-3 rounded-lg border border-border bg-popover p-4"
          >
            <SkeletonCards />
          </div>
        ) : null}

        {/* â”€â”€ Error state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {panelOpen && !loading && error ? (
          <div
            id="search-results"
            data-testid="search-results"
            className="flex flex-col items-start gap-3 rounded-lg border border-border bg-popover p-4"
          >
            <p className="text-sm text-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={refetch}>
              Try again
            </Button>
          </div>
        ) : null}

        {/* â”€â”€ Results panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {showPanel ? (
          <div
            ref={resultsRef}
            id="search-results"
            data-testid="search-results"
            role="listbox"
            aria-label="Search results"
            className="absolute top-full z-[var(--z-overlay)] mt-2 flex max-h-96 w-full flex-col gap-3 overflow-y-auto rounded-lg border border-border bg-popover p-4 shadow-lg"
          >
            {hasResults ? (
              results.map((item, index) => (
                <div
                  key={item.id}
                  id={`result-${item.id}`}
                  role="option"
                  aria-selected={index === activeIndex}
                >
                  <ResultCard
                    item={item}
                    active={index === activeIndex}
                    onMouseEnter={() => handleResultMouseEnter(index)}
                    onOpen={() => reportOpen(item)}
                  />
                </div>
              ))
            ) : (
              <div className="flex flex-col gap-2 p-2">
                <p className="font-display font-medium text-card-foreground">
                  No portfolios match
                </p>
                <p className="text-sm text-muted-foreground">
                  Try a different role, tag, or title.
                </p>
                <Button variant="outline" size="sm" onClick={reset}>
                  Clear search
                </Button>
              </div>
            )}
          </div>
        ) : null}

        {/* â”€â”€ Empty gallery (no data at all) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {!loading && !error && total === 0 && !panelOpen ? (
          <div
            data-testid="search-results"
            className="flex flex-col gap-2 rounded-lg border border-border bg-card p-6"
          >
            <p className="font-display text-lg font-medium text-card-foreground">
              No accepted portfolios yet.
            </p>
            <p className="text-sm text-muted-foreground">
              Be the first. The gallery fills after the first curation review.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
