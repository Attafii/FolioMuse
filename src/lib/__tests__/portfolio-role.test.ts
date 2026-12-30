import {describe,it,expect} from "vitest";
import { resolvePortfolioRole, hasGallerySearchIntent, matchResumeToSummaries, uniquePublicPortfolioSummaries } from "@/lib/portfolio-role";
import type {GalleryItemSummary} from "@/domain/curation/types";
const cases=[
 ["Find me a frontend engineer portfolio with design systems","Frontend"],
 ["Find me a QA engineer portfolio","QA"],
 ["Find me a product designer portfolio","Product Designer"],
 ["Find me a backend engineer portfolio with React familiarity","Backend"],
 ["Find me a full stack engineer portfolio with React","Full Stack"],
 ["Find me a mobile developer portfolio with React Native","Mobile"],
] as const;
const item=(id:string,role:string,overrides:Partial<GalleryItemSummary>={}):GalleryItemSummary=>({
 id,title:"Fixture",creatorRole:role,styleTags:[],stackTags:[],qualityLevel:"L3",status:"ACCEPTED",complianceStatus:"PASS",
 attribution:{creatorName:"Synthetic creator",sourceUrl:"https://fixture.test/"+id,licenseType:"EXPLICIT_PERMISSION",consentDate:"2026-01-01T00:00:00.000Z"},
 consentTier:"DISPLAY",reviewedAt:null,duplicateOfId:null,mediaUrl:null,...overrides
});
describe("role-aware portfolio matching",()=>{
 it.each(cases)("classifies %s as %s", (query,label)=>{expect(resolvePortfolioRole(query)?.label).toBe(label);expect(hasGallerySearchIntent(query)).toBe(true)});
 it("does not infer AI from maintain, or designer from design systems",()=>{
  expect(resolvePortfolioRole("I maintain an internal application")).toBeNull();
  expect(resolvePortfolioRole("Frontend engineer maintaining design systems and AI tools")?.label).toBe("Frontend");
  expect(resolvePortfolioRole("React Native portfolio")?.label).toBe("Mobile");
  expect(resolvePortfolioRole("AI portfolio")?.label).toBe("AI/ML");
  expect(resolvePortfolioRole("UX designer with product experience")?.label).toBe("UX Designer");
  expect(resolvePortfolioRole("UI/UX designer")?.label).toBe("UI/UX Designer");
  expect(resolvePortfolioRole("Product Designer")?.label).toBe("Product Designer");
  expect(resolvePortfolioRole("Quality Assurance Engineer")?.labels).toContain("Quality Assurance Engineer");
  expect(resolvePortfolioRole("Automation Tester")?.labels).toContain("Automation Tester");
 });
 it("uses exact role first, no cross-role substitution even with related tags and quality",()=>{
  const fe=item("fe","Frontend",{qualityLevel:"L2"}),de=item("de","Designer",{qualityLevel:"L4",stackTags:["React","Tailwind"]});
  expect(matchResumeToSummaries("Frontend engineer with React and Tailwind in design systems",[de,fe],8).map(x=>x.item.id)).toEqual(["fe"]);
  expect(matchResumeToSummaries("QA engineer with React and Tailwind",[de,fe],8)).toEqual([]);
 });
 it("marks broader design-family evidence rather than claiming product specialty",()=>{
  const exact=item("product","Product Designer",{qualityLevel:"L2"}),related=item("design","Designer",{qualityLevel:"L4"});
  const matches=matchResumeToSummaries("Product designer seeking references",[related,exact],8);
  expect(matches.map(x=>x.item.id)).toEqual(["product","design"]);
  expect(matches[1].reasons).toContain("ROLE_FAMILY_MATCH:Designer");
 });
 it("excludes hidden, unaccepted, failing, below-floor and duplicate IDs/sources",()=>{
  const accepted=item("one","Frontend");
  const duplicate=item("two","Frontend",{attribution:{...accepted.attribution,sourceUrl:"https://fixture.test/one/#home"}});
  expect(uniquePublicPortfolioSummaries([accepted,accepted,duplicate,item("hidden","Frontend",{status:"ARCHIVED"}),item("low","Frontend",{qualityLevel:"L1"}),item("linked","Frontend",{duplicateOfId:"one"})]).map(x=>x.id)).toEqual(["one"]);
 });
});
