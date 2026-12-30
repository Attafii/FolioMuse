"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Search, Link2 } from "lucide-react";
import { filterDiscoveryLinks, ROLE_SIGNALS, roleLabels, type DiscoveryLink, type RoleSignal } from "@/lib/discovery/catalog";

const pageSize = 30;
const categories = [{ value: "all", label: "All signals" }, ...ROLE_SIGNALS.map((value) => ({ value, label: roleLabels[value] }))] as const;

export function DiscoveryDirectory({ links }: { links: DiscoveryLink[] }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleSignal | "all">("all");
  const [limit, setLimit] = useState(pageSize);
  const matches = useMemo(() => filterDiscoveryLinks(links, query, role), [links, query, role]);
  const visible = matches.slice(0, limit);
  return (
    <section aria-labelledby="directory-heading" className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(12rem,17rem)]">
          <label className="space-y-2 text-sm font-medium"><span>Search by domain</span><span className="relative block"><Search aria-hidden className="pointer-events-none absolute left-3 top-3.5 size-5 text-muted-foreground" /><input type="search" value={query} maxLength={120} onChange={(event) => { setQuery(event.target.value); setLimit(pageSize); }} placeholder="e.g. github.io" className="h-12 w-full rounded-lg border border-input bg-background pl-10 pr-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" /></span></label>
          <label className="space-y-2 text-sm font-medium"><span>Role signals (not verified professions)</span><select value={role} onChange={(event) => { const value = event.target.value; setRole(ROLE_SIGNALS.find((item) => item === value) ?? "all"); setLimit(pageSize); }} className="h-12 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{categories.map((category) => <option value={category.value} key={category.value}>{category.label}</option>)}</select></label>
        </div>
        <p className="text-sm text-muted-foreground">Filters run in your browser. Open a link to inspect the original website; no third-party preview is loaded here.</p>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="directory-heading" className="font-display text-xl font-semibold">Directory links</h2>
        <p role="status" aria-live="polite" className="font-mono text-xs text-muted-foreground">{matches.length} matching links · {visible.length} shown</p>
      </div>
      {visible.length ? <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {visible.map((link) => {
          const domain = new URL(link.url).hostname;
          return <li key={domain} className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Link2 className="size-5" /></span>
              <div className="min-w-0 flex-1"><a href={link.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-start justify-between gap-2 break-all rounded-md font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label={`Open ${domain} in a new tab`}><span className="pt-1">{domain}</span><ArrowUpRight aria-hidden className="mt-1 size-5 shrink-0" /></a>
                <p className="text-sm text-muted-foreground">{roleLabels[link.roleSignal]}</p>
                <p className="mt-2 text-xs text-muted-foreground">Link checked <time dateTime={link.checkedDate}>{link.checkedDate}</time> · {link.evidence === "manual" ? "Manually inspected" : "Owner-matched repository"}</p>
                <a href={link.source} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1 rounded-md text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label={`Source attribution for ${domain} (new tab)`}>Source attribution <ArrowUpRight aria-hidden className="size-3" /></a>
              </div>
            </div>
          </li>;
        })}
      </ul> : <div className="rounded-xl border border-border bg-card p-8 text-center"><h3 className="font-display font-semibold">No matching links</h3><p className="mt-2 text-sm text-muted-foreground">Try a different domain or role signal.</p><button type="button" onClick={() => { setQuery(""); setRole("all"); setLimit(pageSize); }} className="mt-4 min-h-11 rounded-lg border border-border px-4 font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Clear filters</button></div>}
      {limit < matches.length && <div className="text-center"><button type="button" onClick={() => setLimit((value) => value + pageSize)} className="min-h-12 rounded-lg border border-border bg-card px-6 font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Show more links</button></div>}
      <noscript><p className="rounded-lg border border-border p-4 text-sm">The first {pageSize} links are shown here. Enable JavaScript to search or load more links.</p></noscript>
    </section>
  );
}
