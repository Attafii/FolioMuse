import type { Metadata } from "next";
import { SITE_URL, SITE_TITLE, SITE_DESCRIPTION } from "@/lib/public-site";
import { Geist, Geist_Mono } from "next/font/google";

import { NavBar } from "@/components/ui/tubelight-navbar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ThemeProvider } from "@/lib/theme";
import { SiteBackdrop } from "@/components/site-backdrop";
import { Foliobot } from "@/components/foliobot";
import { Providers } from "@/components/providers";
import { BackToTop } from "@/components/back-to-top";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: SITE_TITLE, template: "%s | FolioMuse" },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: "FolioMuse",
    locale: "en_US",
    type: "website",
    images: [{ url: "/api/og", width: 1200, height: 630, alt: "FolioMuse portfolio inspiration gallery" }],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: ["/api/og"] },
  robots: { index: true, follow: true, "max-image-preview": "large" },
};

/**
 * Sets the theme class before first paint to prevent a flash of the wrong
 * color scheme. Must stay in sync with `applyTheme` in src/lib/theme.tsx.
 */
const themeScript = `(function () {
  try {
    var stored = localStorage.getItem("foliomuse-theme");
    var dark =
      stored === "dark" ||
      ((!stored || stored === "system") &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      // The inline theme script adds/removes the `dark` class on <html>
      // before React hydrates, so the client DOM className intentionally
      // differs from the server-rendered one. suppressHydrationWarning is
      // the documented escape hatch for this exact theme-script pattern
      // (React's warning here is a false positive — the class is applied
      // deliberately before paint to avoid a flash of the wrong theme).
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "FolioMuse",
              url: SITE_URL,
              description: SITE_DESCRIPTION,
              potentialAction: {
                "@type": "SearchAction",
                target: SITE_URL + "/browse?q={search_term_string}",
                "query-input": "required name=search_term_string",
              },
              sameAs: [
                "https://github.com/Attafii/FolioMuse",
              ],
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "FolioMuse",
              url: SITE_URL,
              logo: SITE_URL + "/icon.svg",
              description: SITE_DESCRIPTION,
            }),
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <Providers>
          <ThemeProvider>
            <SiteBackdrop />
            {/* Spacer so the fixed pill never overlaps content on desktop. */}
            <div aria-hidden className="h-16 sm:h-14" />
            {/* Nav items (with lucide icon components) live inside the client
                module — functions cannot cross the server->client boundary. */}
            <NavBar
              rightSlot={
                <span className="inline-flex">
                  <ThemeToggle />
                </span>
              }
            />
            {children}
            <Foliobot />
            <BackToTop />
          </ThemeProvider>
        </Providers>
      </body>
    </html>
  );
}
