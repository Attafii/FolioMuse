import {describe,it,expect,vi} from "vitest";
import {readFileSync} from "node:fs";
import type {GalleryItemSummary} from "@/domain/curation/types";
const spies=vi.hoisted(()=>({search:vi.fn(),reserve:vi.fn()}));
vi.mock("@/domain/curation/curation-service",()=>({CurationServiceImpl:class{listAcceptedFiltered=spies.search}}));
vi.mock("@/persistence/gallery-repository-prisma",()=>({GalleryRepositoryPrisma:class{},AuditRepositoryPrisma:class{}}));
vi.mock("@/persistence/provenance-repository-prisma",()=>({ProvenanceRepositoryPrisma:class{}}));
vi.mock("@/lib/chat-budget",()=>({reserveChatBudget:spies.reserve}));
import {POST} from "../route";
const fixture=process.env.FOLIOMUSE_ACCEPTED_FIXTURE;
type AcceptedRecord={id:string;title:string;creatorRole:string;sourceUrl:string;styleTags:string[];stackTags:string[];qualityLevel:"L2"|"L3"|"L4"};
function summary(r:AcceptedRecord):GalleryItemSummary{return {...r,status:"ACCEPTED",complianceStatus:"PASS",consentTier:"DISPLAY",reviewedAt:null,duplicateOfId:null,mediaUrl:null,attribution:{creatorName:"Public catalog fixture marker",sourceUrl:r.sourceUrl,licenseType:"EXPLICIT_PERMISSION",consentDate:"2026-01-01T00:00:00Z"}}}
describe.skipIf(!fixture)("Foliobot local role search using actual public accepted snapshot",()=>{
 it("returns the intended position across realistic mixed-skill queries",async()=>{
  const rows=Object.values(JSON.parse(readFileSync(fixture!,"utf8")) as Record<string,{items:AcceptedRecord[]}>).flatMap(group=>group.items.map(summary));
  spies.search.mockImplementation(async(query:{role?:string[],pageSize:number})=>{const items=rows.filter(item=>!query.role||query.role.includes(item.creatorRole));return {total:items.length,items:items.slice(0,query.pageSize)}});
  const cases=[
   ["Find me a frontend engineer portfolio with design systems","Frontend"],
   ["Find me a QA engineer portfolio",""],
   ["Find me a product designer portfolio","Designer"],
   ["Find me a backend engineer portfolio with React familiarity","Backend"],
   ["Find me a full stack engineer portfolio with React","Full Stack"],
   ["Find me a mobile developer portfolio with React Native","Mobile"],
  ] as const;
  const fetcher=vi.spyOn(globalThis,"fetch").mockRejectedValue(Error("Must not invoke external AI for role search"));
  try{
   for(const [query,expected] of cases){
    const response=await POST(new Request("https://fixture.test/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({intent:"search",allowProvider:true,messages:[{role:"user",content:query}]})}));
    expect(response.status).toBe(200);
    const data=await response.json() as {content:string,portfolios:{id:string,creatorRole:string,sourceUrl:string}[]};
    expect(data.portfolios.length>0).toBe(Boolean(expected));
    expect(data.portfolios.every(item=>item.creatorRole===expected&&rows.some(r=>r.id===item.id)&&Boolean(item.sourceUrl))).toBe(true);
    expect(new Set(data.portfolios.map(item=>item.id)).size).toBe(data.portfolios.length);
    if(expected==="Designer")expect(data.content).toContain("not verified");
    if(!expected)expect(data.content).toContain("No unrelated roles were substituted");
   }
   expect(fetcher).not.toHaveBeenCalled();expect(spies.reserve).not.toHaveBeenCalled();
  }finally{fetcher.mockRestore()}
 });
});
