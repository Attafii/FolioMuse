import type { QualityLevel } from "@/domain/curation/types";

/** Display scale derived from the existing editorial rubric, not a user review. */
const LEVELS = {
  L0: { label: "Unusable", score: 1 },
  L1: { label: "Minimal", score: 2 },
  L2: { label: "Adequate", score: 3 },
  L3: { label: "Strong", score: 4 },
  L4: { label: "Exemplary", score: 5 },
} as const satisfies Record<QualityLevel, { label: string; score: number }>;

export function curationRating(level: QualityLevel) {
  const { label, score } = LEVELS[level];
  return { level, label, score, max: 5 as const, kind: "EDITORIAL_CURATION" as const };
}
export function curationLabel(level: QualityLevel) {
  const rating = curationRating(level);
  return `${level} · ${rating.label}`;
}
export function requestedQualityLevels(query: string): QualityLevel[] | undefined {
  const explicit = query.match(/\b([1-5])\s*(?:stars?|\/5)\b/i);
  if (explicit) return (Object.keys(LEVELS) as QualityLevel[]).filter((level) => LEVELS[level].score === Number(explicit[1]));
  if (/\b(?:best|top|exemplary)\b/i.test(query)) return ["L4"];
  if (/\b(?:high quality|strong)\b/i.test(query)) return ["L3", "L4"];
  return undefined;
}
