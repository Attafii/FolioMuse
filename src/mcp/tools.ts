// MCP tool definitions + handlers (plan T14, pillar 3).
//
// Safe-projection contract (ADR-0001/0003 D9 â€” hard charter line):
//   * NO tool returns full item content. Our schema does not even store
//     contentBlob/structureJSON; outputs are metadata + curated descriptors.
//   * NO "clone portfolio" tool exists and none will be built (NG1/NG4):
//     agents may search, reference, and derive from aggregated patterns;
//     verbatim copying is refused at the protocol level by omission.
//   * Patterns respect the R2 floor (â‰¥3 items / â‰¥2 creators); below-floor
//     groups are flagged r2FloorMet=false â†’ callers must say "insufficient
//     data" instead of inventing single-source lessons (R2/R4).
// All inputs are validated with Zod 4 (Standard Schema) by the SDK.

import { z } from "zod";

import {
  USAGE_NOTE,
  getPortfolioReference,
  getAggregatedPatterns,
  listAcceptedSummaries,
  matchResumeToSummaries,
  searchAcceptedFiltered,
} from "./data";
import { curationRating } from "@/lib/curation-rating";
import type { GalleryItemSummary } from "@/domain/curation/types";
import { resolvePortfolioRole, isRoleOnlyQuery, isNaturalRoleQuery, matchesPortfolioRole, uniquePublicPortfolioSummaries, isExactRole, relatedRoleLabels } from "@/lib/portfolio-role";

/** Attribution-safe wire shape for summaries (deliberately minimal). */
function toSummaryWire(item: GalleryItemSummary) {
  return {
    id: item.id,
    title: item.title,
    creatorName: item.attribution.creatorName,
    sourceUrl: item.attribution.sourceUrl,
    licenceType: item.attribution.licenseType,
    consentTier: item.consentTier,
    creatorRole: item.creatorRole,
    styleTags: item.styleTags,
    stackTags: item.stackTags,
    qualityLevel: item.qualityLevel,
    curationRating: curationRating(item.qualityLevel),
    screenshotUrl: item.mediaUrl,
    detailHint: `get_portfolio_reference(id="${item.id}")`,
    githubUrl: item.githubUrl ?? null,
  };
}

const LimitSchema = z.number().int().min(1).max(25).default(10);

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  handler: (args: unknown) => Promise<{ content: { type: "text"; text: string }[] }>;
}

export const TOOLS: ToolDef[] = [
  {
    name: "search_portfolios",
    description:
      "Search the FolioMuse gallery of real, attributed portfolios. " +
      "Filter by free-text query or requested role/role alias (QA|Product Designer|Designer|Frontend|Backend|Full Stack|AI/ML|Mobile|DevOps|Data|Game Dev|Security), " +
      "and/or tags. Returns attribution-safe metadata, editorial curation levels (not reviews) and live screenshot URLs only.",
    inputSchema: z.object({
      q: z.string().max(120).optional().describe("Free text matched against title, creator, role, and tags."),
      role: z.string().max(40).optional().describe("Exact role filter (case-insensitive)."),
      tag: z.string().max(40).optional().describe("Match items carrying this style or stack tag."),
      limit: LimitSchema.describe("Max results (1-25)."),
    }),
    handler: async (raw) => {
      const args = (await z
        .object({
          q: z.string().max(120).optional(),
          role: z.string().max(40).optional(),
          tag: z.string().max(40).optional(),
          limit: LimitSchema.optional(),
        })
        .parseAsync(raw ?? {})) as { q?: string; role?: string; tag?: string; limit?: number };

      const limit = Math.min(args.limit ?? 10, 25);
      const target=resolvePortfolioRole(args.role?.trim()||args.q?.trim()||"");
      const roleQuery=Boolean(target&&args.q&&(args.role?isRoleOnlyQuery(args.q,target):isNaturalRoleQuery(args.q,target)));
      const base = {
        q: roleQuery?undefined:args.q?.trim()||undefined,
        role: args.role?.trim()?(target?.exact??[args.role.trim()]):target?.exact,
        sort: "quality" as const,
        page: 1,
      };

      // Query exact specialist categories before considering the broader Designer family.
      async function load(role?:string[]){
        let page=await searchAcceptedFiltered({...base,role,style:args.tag?[args.tag]:undefined,pageSize:limit});
        if(page.items.length===0&&args.tag)page=await searchAcceptedFiltered({...base,role,stack:[args.tag],pageSize:limit});
        return page;
      }
      let page=await load(base.role);
      let results=uniquePublicPortfolioSummaries(page.items).filter(item=>!target||isExactRole(item.creatorRole,target)).slice(0,limit);
      if(target&&!results.length){const related=relatedRoleLabels(target);if(related.length){page=await load(related);results=uniquePublicPortfolioSummaries(page.items).filter(item=>matchesPortfolioRole(item.creatorRole,target)).slice(0,limit);}}
      const payload = {
        totalMatchingGalleryItems: page.total,
        matches: results.length,
        requestedRole:target?.label??args.role??null,
        matchNote:results.length===0?`No matching approved references${target?` for ${target.label}`:args.role?` for ${args.role}`:""}; no unrelated roles substituted.`:target&&results.some(item=>!isExactRole(item.creatorRole,target))?`Related role-family references are not verified ${target.label} specialists.`:roleQuery?"Natural-language position was used as a role filter; specific skills are not verified by this search.":null,
        results: results.map(toSummaryWire),
        usageNote: USAGE_NOTE,
      };
      return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
    },
  },

  {
    name: "get_portfolio_reference",
    description:
      "Get the full safe reference for one portfolio by id: captures (live screenshot URLs), page index, " +
      "which sections exist (presence only), curated strengths, stack evidence, provenance/attribution, " +
      "licence & consent tier, similar examples, and the do-not-copy contract. Use after search_portfolios.",
    inputSchema: z.object({
      id: z.string().min(1).max(64).describe("GalleryItem id from search_portfolios."),
    }),
    handler: async (raw) => {
      const args = (await z.object({ id: z.string().min(1).max(64) }).parseAsync(raw ?? {})) as {
        id: string;
      };
      const detail = await getPortfolioReference(args.id);
      if (!detail) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ error: "not_found_or_not_public", id: args.id }, null, 2),
            },
          ],
        };
      }
      const payload = {
        id: detail.id,
        title: detail.title,
        creatorName: detail.attribution.creatorName,
        sourceUrl: detail.attribution.sourceUrl,
        githubUrl: detail.githubUrl ?? null,
        creatorRole: detail.creatorRole,
        styleTags: detail.styleTags,
        stackTags: detail.stackTags,
        qualityLevel: detail.qualityLevel,
        curationRating: curationRating(detail.qualityLevel),
        consentTier: detail.consentTier,
        licence: detail.provenance?.licence ?? null,
        captures: {
          desktopUrl: detail.desktopMediaUrl,
          mobileUrl: detail.mobileMediaUrl,
        },
        pageIndex: detail.pageIndex,
        sectionsPresence: detail.sections,
        strengths: detail.strengths,
        stackEvidence: detail.stackEvidence,
        captureFreshness: detail.captureFreshness,
        similarExamples: detail.similarExamples.map((s) => ({
          id: s.id,
          title: s.title,
          creatorName: s.attribution.creatorName,
          sourceUrl: s.attribution.sourceUrl,
        })),
        doNotCopy:
          "Structure-level reference only. The copy, imagery, branding, and assets belong to the creator. " +
          "Derive your own original design; never reproduce theirs verbatim (R1â€“R8).",
        usageNote: USAGE_NOTE,
      };
      return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
    },
  },

  {
    name: "list_section_patterns",
    description:
      "List section patterns (hero, project grid, contact CTA, â€¦) aggregated from a bounded eligible sample (up to 500 section records). " +
      "Each pattern reports itemCount, distinctCreators, and whether the R2 floor (â‰¥3 items / â‰¥2 creators) " +
      "is met. Below-floor patterns MUST be treated as insufficient data â€” no single-source lessons exist.",
    inputSchema: z.object({}),
    handler: async () => {
      const patterns = await getAggregatedPatterns();
      const payload = {
        patterns,
        floorRule: "R2: advice requires â‰¥3 items AND â‰¥2 distinct creators.",
        usageNote: USAGE_NOTE,
      };
      return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
    },
  },

  {
    name: "recommend_portfolios_for_resume",
    description:
      "Given a developer's resume / bio text (skills, roles, technologies), rank a role-filtered bounded eligible sample (up to 500) and return the " +
      "best-matching attributed portfolios for the requested role before skills/quality, each with machine-readable reason codes " +
      "(ROLE_MATCH / ROLE_FAMILY_MATCH / TAG_MATCH / QUALITY). Metadata-only; pair with get_portfolio_reference for details.",
    inputSchema: z.object({
      resumeText: z.string().min(20).max(8000).describe("Plain-text resume, bio, or skills summary."),
      limit: LimitSchema.describe("Max recommendations (1-25)."),
    }),
    handler: async (raw) => {
      const args = (await z
        .object({ resumeText: z.string().min(20).max(8000), limit: LimitSchema.optional() })
        .parseAsync(raw ?? {})) as { resumeText: string; limit?: number };

      const target=resolvePortfolioRole(args.resumeText);
      let all = await listAcceptedSummaries(target?.exact);
      if(target&&!uniquePublicPortfolioSummaries(all).some(item=>isExactRole(item.creatorRole,target))){const related=relatedRoleLabels(target);if(related.length)all=await listAcceptedSummaries(related);}
      const matches = matchResumeToSummaries(args.resumeText, all, args.limit ?? 8);
      const payload = {
        analyzedItems: all.length,
        requestedRole:target?.label??null,
        matchNote:matches.length===0?`No matching approved references${target?` for ${target.label}`:""}; no unrelated roles substituted.`:target&&matches.some(match=>!isExactRole(match.item.creatorRole,target))?`Related role-family references are not verified ${target.label} specialists.`:null,
        recommendations: matches.map((m) => ({
          score: m.score,
          reasons: m.reasons,
          ...toSummaryWire(m.item),
        })),
        usageNote: USAGE_NOTE,
      };
      return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
    },
  },
];
