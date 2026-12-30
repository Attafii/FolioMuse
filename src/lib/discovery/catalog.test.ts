import { describe, expect, it } from "vitest";
import rawLinks from "./links.json";
import { discoveryLinks, filterDiscoveryLinks, loadDiscoveryLinks, safeDiscoveryLink } from "./catalog";

const valid = { url: "https://example.github.io/", source: "https://github.com/example/example.github.io", checkedDate: "2026-12-30", roleSignal: "developer", evidence: "owner-repository" };

describe("separate link-only discovery directory", () => {
  it("keeps each pre-reviewed dataset row and exactly one per canonical hostname", () => {
    expect(discoveryLinks.length).toBe(rawLinks.length);
    expect(discoveryLinks).toHaveLength(297);
    expect(new Set(discoveryLinks.map((link) => new URL(link.url).hostname)).size).toBe(297);
  });
  it("has no gallery, media, rating, content or consent data", () => {
    expect(discoveryLinks.every((link) => Object.keys(link).sort().join(",") === "checkedDate,evidence,roleSignal,source,url")).toBe(true);
    expect(safeDiscoveryLink({...valid, rating: 5})).toBe(false);
  });
  it("rejects unsafe, private, tokenized and source mismatch links", () => {
    for(const url of ["http://example.github.io/", "javascript:alert(1)", "https://127.0.0.1/", "https://[::1]/", "https://test.local/", "https://example.github.io/?token=private", "https://user:pass@example.github.io/", "https://example.github.io/admin", "https://example.github.io/#token", "https://another.github.io/"]){
      expect(safeDiscoveryLink({...valid,url})).toBe(false);
    }
    expect(safeDiscoveryLink({...valid,source:"https://example.com"})).toBe(false);
    expect(safeDiscoveryLink({...valid,roleSignal:"QA Engineer"})).toBe(false);
  });
  it("deduplicates canonical host and only includes valid links", () => {
    expect(loadDiscoveryLinks([valid,{...valid,url:"https://example.github.io"},{...valid,url:"https://localhost/"}])).toHaveLength(1);
  });
  it("filters case-insensitive domain and role signals without profession inference", () => {
    expect(filterDiscoveryLinks([valid] as typeof discoveryLinks,"EXAMPLE","developer")).toHaveLength(1);
    expect(filterDiscoveryLinks([valid] as typeof discoveryLinks,"example","designer")).toHaveLength(0);
    expect(filterDiscoveryLinks([valid] as typeof discoveryLinks,"QA Engineer","all")).toHaveLength(0);
  });
});
