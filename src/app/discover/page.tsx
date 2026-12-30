import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { DiscoveryDirectory } from "@/components/discovery-directory";
import { discoveryLinks } from "@/lib/discovery/catalog";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: "Discovery links",
  description: "Explore independently listed public portfolio links. Separate from the reviewed FolioMuse gallery.",
  alternates: { canonical: "/discover" },
  robots: { index: false, follow: true },
};

export default function DiscoverPage() {
  return <><main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6 md:pt-16 lg:px-8">
    <header className="mb-10 grid gap-6 border-b border-border pb-9 md:grid-cols-[minmax(0,1fr)_minmax(13rem,18rem)] md:items-end">
      <div className="space-y-4"><p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">FolioMuse / Discovery index</p><h1 className="max-w-3xl font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Find more portfolio sites.</h1><p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">A link-only index for exploring public examples directly. Links were reachable when checked and show portfolio-related signals, but are not editorially reviewed, creator-approved or verified for professional identity.</p><Link href="/browse" className="inline-flex min-h-11 items-center gap-2 rounded-md font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Browse the curated gallery <ArrowRight aria-hidden className="size-4" /></Link></div>
      <div className="rounded-xl border border-border bg-card p-5"><div className="flex items-center justify-between gap-3"><span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Separate directory</span><ExternalLink aria-hidden className="size-5 text-primary" /></div><p className="mt-4 font-display text-5xl font-semibold tracking-tight tabular-nums">{discoveryLinks.length}</p><p className="mt-1 font-medium">checked external links</p><p className="mt-3 text-sm leading-relaxed text-muted-foreground">No ratings, screenshots, gallery reviews or AI/MCP recommendation eligibility.</p></div>
    </header>
    <DiscoveryDirectory links={discoveryLinks} />
    <aside className="mt-12 space-y-3 rounded-xl border border-border bg-card p-6" aria-labelledby="rights-heading"><h2 id="rights-heading" className="font-display text-xl font-semibold">Report a link or request removal</h2><p className="text-sm leading-relaxed text-muted-foreground">Sites can change after their check date. If a link is broken, misleading, inappropriate, or you own the site and want it removed, send the link and a short explanation. We do not need credentials or private documents.</p><p className="flex flex-wrap items-center gap-x-5 gap-y-2"><a href="mailto:hi@attafii.dev" className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Email hi@attafii.dev</a><Link href="/privacy#creator-rights" className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Privacy and creator rights</Link></p></aside>
  </main><Footer /></>;
}
