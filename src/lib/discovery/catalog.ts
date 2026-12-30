import rawLinks from "./links.json";

export const ROLE_SIGNALS = ["developer", "designer", "mixed"] as const;
export type RoleSignal = (typeof ROLE_SIGNALS)[number];
export type DiscoveryLink = {
  url: string;
  source: string;
  checkedDate: string;
  roleSignal: RoleSignal;
  evidence: "manual" | "owner-repository";
};

// This is a separate link directory, never an eligible GalleryItem or AI/MCP corpus.
export function safeDiscoveryLink(value: unknown): value is DiscoveryLink {
  if (!value || typeof value !== "object") return false;
  const link = value as Record<string, unknown>;
  if (Object.keys(link).sort().join(",") !== "checkedDate,evidence,roleSignal,source,url") return false;
  if (typeof link.url !== "string" || typeof link.source !== "string" || typeof link.checkedDate !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(link.checkedDate) || !Number.isFinite(Date.parse(link.checkedDate))) return false;
  if (!ROLE_SIGNALS.some((role) => role === link.roleSignal) || !["manual", "owner-repository"].includes(String(link.evidence))) return false;
  try {
    const url = new URL(link.url), source = new URL(link.source);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash || url.pathname !== "/") return false;
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(url.hostname) || /^\d+(?:\.\d+){3}$|\.(?:local|internal|localhost|test|invalid)$/.test(url.hostname) || url.hostname.startsWith("xn--")) return false;
    if (source.protocol !== "https:" || source.hostname !== "github.com" || source.port || source.username || source.password || source.search || source.hash) return false;
    const parts = source.pathname.split("/").filter(Boolean);
    if (parts.length !== 2 || !parts.every((part) => /^[a-z0-9_.-]+$/i.test(part))) return false;
    if (link.evidence === "owner-repository" && (parts[1].toLowerCase() !== `${parts[0].toLowerCase()}.github.io` || url.hostname !== parts[1].toLowerCase())) return false;
    return true;
  } catch { return false; }
}

export function loadDiscoveryLinks(values: readonly unknown[]): DiscoveryLink[] {
  const hosts = new Set<string>();
  return values.filter(safeDiscoveryLink).filter((link) => {
    const hostname = new URL(link.url).hostname;
    if (hosts.has(hostname)) return false;
    hosts.add(hostname);
    return true;
  });
}

export const discoveryLinks = loadDiscoveryLinks(rawLinks);

export const roleLabels: Record<RoleSignal, string> = {
  developer: "Development signal",
  designer: "Design signal",
  mixed: "Design + development signals",
};

export function filterDiscoveryLinks(links: readonly DiscoveryLink[], query: string, role: RoleSignal | "all") {
  const text = query.toLowerCase().trim().slice(0, 120);
  return links.filter((link) => (role === "all" || link.roleSignal === role) &&
    (!text || new URL(link.url).hostname.includes(text)));
}
