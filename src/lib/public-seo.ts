import { SITE_DESCRIPTION, SITE_URL } from "./public-site";

export const websiteId = `${SITE_URL}/#website`;
export const organizationId = `${SITE_URL}/#organization`;

/** The canonical home page identifies the site. Do not repeat this graph on every route. */
export function homeStructuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": websiteId, name: "FolioMuse", alternateName: ["Folio Muse", "foliomuse.attafii.dev"], url: `${SITE_URL}/`, description: SITE_DESCRIPTION, publisher: { "@id": organizationId } },
      { "@type": "Organization", "@id": organizationId, name: "FolioMuse", url: `${SITE_URL}/`, logo: `${SITE_URL}/icon.svg`, description: SITE_DESCRIPTION, sameAs: ["https://github.com/Attafii/FolioMuse"] },
    ],
  };
}

/** Do not interpolate raw user data into a JSON-LD script. */
export function safeStructuredData(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
