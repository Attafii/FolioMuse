import { describe, expect, it } from "vitest";
import catalogQuarantine from "@/lib/catalog-quarantine.json";
import { buildGalleryWhere, buildPublicGalleryWhere, buildGalleryOrderBy } from "@/lib/gallery-query";

describe("public gallery eligibility", () => {
  it("requires accepted, compliant, current consent and reviewed removal suppression", () => {
    const now = new Date("2026-12-27T00:00:00Z");
    const predicate = buildPublicGalleryWhere(now);
    expect(predicate).toEqual({
      status: "ACCEPTED",
      complianceStatus: "PASS",
      qualityLevel: { in: ["L2", "L3", "L4"] },
      duplicateOfId: null,
      NOT: catalogQuarantine.map(({ id, sourceUrl }) => ({ id, attribution: { is: { sourceUrl } } })),
      consent: { is: {
        tier: { in: ["DISPLAY", "PATTERN_DERIVE", "FULL"] },
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      } },
      removalRecords: { none: { status: { in: ["EFFECTIVE", "COMPLETED"] } } },
    });
    expect(JSON.stringify(predicate)).not.toContain("REQUESTED");
  });

  it("search and consent filters narrow, rather than replace, public eligibility", () => {
    const where = buildGalleryWhere({
      q: "designer", quality: ["L0"], consent: ["DISPLAY"], source: ["https://example.test"],
      sort: "title-asc", page: 1, pageSize: 12,
    });
    expect(where.status).toBe("ACCEPTED");
    expect(where.complianceStatus).toBe("PASS");
    expect(where.consent).toMatchObject({ is: { revokedAt: null, OR: expect.any(Array) } });
    expect(where.removalRecords).toEqual({ none: { status: { in: ["EFFECTIVE", "COMPLETED"] } } });
    expect(where.qualityLevel).toEqual({ in: ["L2", "L3", "L4"] });
    expect(where.duplicateOfId).toBeNull();
    expect(catalogQuarantine).toHaveLength(9);
    expect(where.NOT).toEqual(buildPublicGalleryWhere().NOT);
    expect(where.AND).toEqual([
      { qualityLevel: { in: ["L0"] } },
      { consent: { is: { tier: { in: ["DISPLAY"] } } } },
      { attribution: { sourceUrl: { in: ["https://example.test"] } } },
    ]);
    expect(where.OR).toHaveLength(5);
  });

  it("orders tied sort values deterministically for SSR and public API pagination", () => {
    for (const sort of ["newest", "quality", "title-asc", "title-desc"] as const) {
      expect(buildGalleryOrderBy({ q: "", sort, page: 1, pageSize: 12 })).toContainEqual({ id: "asc" });
    }
  });
});
