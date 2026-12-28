"use client";

import { useState } from "react";
import { Link as LinkIcon, Check } from "lucide-react";

/**
 * Share buttons for portfolio detail page.
 *
 * - Twitter: Opens intent URL
 * - LinkedIn: Opens share URL
 * - Copy link: Copies to clipboard
 * - All buttons are accessible with proper labels
 */

interface ShareButtonsProps {
  title: string;
  url: string;
}

function TwitterIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

export function ShareButtons({ title, url }: ShareButtonsProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "unavailable">("idle");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus("copied");
    } catch { setCopyStatus("unavailable"); }
  }

  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(`Check out this portfolio: ${title}`);

  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <span className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
        Share
      </span>
      <a
        href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Share on Twitter"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <TwitterIcon className="h-3.5 w-3.5" />
      </a>
      <a
        href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Share on LinkedIn"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LinkedinIcon className="h-3.5 w-3.5" />
      </a>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copyStatus === "copied" ? "Link copied" : "Copy link"}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {copyStatus === "copied" ? (
          <Check className="h-3.5 w-3.5 text-green-500" />
        ) : (
          <LinkIcon className="h-3.5 w-3.5" />
        )}
      </button>
      <span role="status" className="text-xs text-muted-foreground">{copyStatus === "copied" ? "Link copied" : copyStatus === "unavailable" ? "Clipboard unavailable. Select the link below." : ""}</span>
      {copyStatus === "unavailable" && <input aria-label="Portfolio share link" readOnly value={url} onFocus={e=>e.currentTarget.select()} className="w-full min-w-0 rounded-md border border-border bg-background p-2 text-xs" />}
    </div>
  );
}
