import { describe, expect, it } from "vitest";
import { curationRating, requestedQualityLevels } from "@/lib/curation-rating";
import { isFounderPortfolio, utcRotationIndex } from "@/lib/featured-rotation";
import { CARD_FIXTURES } from "@/components/gallery-card-fixtures";

describe("editorial quality and rotating placement", () => {
  it("maps the five recorded rubric levels monotonically, not as user reviews", () => {
    const levels = ["L0", "L1", "L2", "L3", "L4"] as const;
    expect(levels.map((level) => curationRating(level).score)).toEqual([1,2,3,4,5]);
    expect(curationRating("L2")).toMatchObject({ label:"Adequate", kind:"EDITORIAL_CURATION", max:5 });
    expect(requestedQualityLevels("3 stars")).toEqual(["L2"]);
    expect(requestedQualityLevels("4 stars")).toEqual(["L3"]);
    expect(requestedQualityLevels("5 stars")).toEqual(["L4"]);
    expect(requestedQualityLevels("high quality")).toEqual(["L3","L4"]);
  });
  it("verifies founder by exact creator and HTTPS root domain, not ID alone", () => {
    const sample = CARD_FIXTURES.mediaPresent;
    const owner = {...sample, attribution:{...sample.attribution,creatorName:"Ahmed Attafi",sourceUrl:"https://attafii.dev/"}};
    expect(isFounderPortfolio(owner)).toBe(true);
    expect(isFounderPortfolio({...owner,attribution:{...owner.attribution,creatorName:"Someone else"}})).toBe(false);
    for(const sourceUrl of ["https://attafii.dev.example.com/","https://attafii.dev/admin","http://attafii.dev/","https://evil.example/?attafii.dev"]) {
      expect(isFounderPortfolio({...owner,attribution:{...owner.attribution,sourceUrl}})).toBe(false);
    }
  });
  it("rotates once per UTC day through a stable eligible set, no same-day drift", () => {
    const start = Date.UTC(2026,11,27);
    const picks = Array.from({length:7},(_,i)=>utcRotationIndex(new Date(start+i*86400000),7));
    expect(new Set(picks).size).toBe(7);
    expect(utcRotationIndex(new Date(start+7*86400000),7)).toBe(picks[0]);
    expect(utcRotationIndex(new Date(start+86399999),7)).toBe(picks[0]);
    expect(utcRotationIndex(new Date(start),0)).toBeNull();
  });
});
