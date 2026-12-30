import type { Metadata } from "next";

import { SectionGuideBrowser } from "@/components/sections/section-guide-browser";
import Link from "next/link";

export const metadata: Metadata = {
  alternates: { canonical: "/sections" },
  openGraph: { siteName: "FolioMuse", title: "Section Intelligence | FolioMuse", description: "Explore practical portfolio section guidance, examples and prompts.", url: "/sections", images: [{ url: "/api/og", width: 1200, height: 630, alt: "FolioMuse portfolio inspiration gallery" }] },
  twitter: { card: "summary_large_image", title: "Section Intelligence | FolioMuse", description: "Explore practical portfolio section guidance, examples and prompts.", images: ["/api/og"] },
  title: "Portfolio Section Guides and Examples",
  description:
    "Explore practical portfolio section guides for hero, about, projects, case studies and contact, with prompts for original work.",
};

export default function SectionsPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 lg:px-8">
      <header className="space-y-3">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">Section Intelligence</p>
        <h1 id="sections-heading" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Portfolio section guides</h1>
        <p className="max-w-[65ch] leading-relaxed text-muted-foreground">Study practical guidance and starter prompts for hero, about, project, case study and contact sections. Use the prompts with your own content in your preferred tools; FolioMuse does not automatically generate or publish your site.</p>
        <Link href="/browse" className="inline-block text-sm font-medium text-primary underline">Explore attributed portfolio examples</Link>
      </header>
      <SectionGuideBrowser />
    </main>
  );
}
