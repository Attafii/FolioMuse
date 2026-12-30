# ADR-0010: Separate public link-only discovery index

Date: 2026-12-30
Status: Owner-approved design; release requires exact review.

## Decision

Add `/discover`, consisting only of a bounded source-attributed list of external HTTPS root URLs. The curated human gallery and all existing consent, editorial quality, anti-cloning and AI/MCP gates are unchanged. This is not a new source of GalleryItems, screenshots, ratings, search/ranking events or derived AI patterns. No database migration, scraping service, new provider or request-time probe. Filtering stays in the browser and external links use noreferrer/noopener. Destination data can change; the displayed date is the observed check, not a continuing safety guarantee. Creator/report requests go to the already approved rights contact; review and remove from this static manifest via reviewed release. No claims of owner consent or professional identity.

## Inputs and constraints

Prior bounded screening of 1,288 new canonical host candidates found 391 site/role/work/about positives, no display grants. 291 have an exact owner-matched root GitHub Pages repository, plus 6 independent manually inspected public personal portfolio links. All 297 returned direct HTTPS 200 HTML, public DNS and robots allowance in that run; no redirects followed, no authentication or private addresses. 94 remaining structural positives withheld. Manually observed role terminology and broad structural role signals are explicitly not verified professions. 290 owner-link signals, 7 manually reviewed (including one owner match); 239 development signals, 15 design signals, 43 mixed. Existing 1,081 eligible gallery records and all 2,064 known host exclusions used in prior dedup pass stay unchanged. Data manifest contains only exact URL, source repository URL, date, broad role signal and evidence method. No copied portfolio content, names, media or private data. Source list license notice is preserved in `docs/discovery-source-notice.md`; it grants no rights to destination sites.

## Design and verification

Existing token system, text-forward directory, large labeled filters and external-link indicators. No new dependencies. Taste skill identified by AGENTS.md is unavailable in installed skills; owner coordinating root authorized use of vendored frontend-design, accessibility and UI/UX Pro Max equivalent for this bounded page, not an untrusted new skill. No UI component imports from external preview assets. No new telemetry: discovery filter input and external choices never feed gallery ranking; this deliberately preserves the privacy/beta policy for deferred anonymous writes. Exact integration review includes input rejection, dedup, boundary isolation, mobile/desktop keyboard navigation, light/dark and reduced motion, source attribution, creator rights and no third-party requests until click. Rollback removes only route/nav/link dataset; existing gallery data untouched.
