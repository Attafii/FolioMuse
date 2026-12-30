import {describe,it,expect,vi} from "vitest";
import {readFileSync} from "node:fs";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {GalleryItemSummary} from "@/domain/curation/types";
const spies=vi.hoisted(()=>({source:[] as GalleryItemSummary[],search:vi.fn(),list:vi.fn()}));
vi.mock("../data",async()=>{
 const rank=await import("@/lib/portfolio-role");
 return {USAGE_NOTE:"Reference & derive only. Never copy.",searchAcceptedFiltered:spies.search,listAcceptedSummaries:spies.list,
  matchResumeToSummaries:rank.matchResumeToSummaries,getPortfolioReference:vi.fn(async()=>null),getAggregatedPatterns:vi.fn(async()=>[])};
});
import {createServer} from "../server-factory";
import {TOOLS} from "../tools";
import {handleMcpHttp} from "../http";
const fixture=process.env.FOLIOMUSE_ACCEPTED_FIXTURE;
type AcceptedRecord={id:string;title:string;creatorRole:string;sourceUrl:string;styleTags:string[];stackTags:string[];qualityLevel:"L2"|"L3"|"L4"};
function summary(record:AcceptedRecord):GalleryItemSummary{
 // Fixture records were sampled from the live public accepted list. The non-display
 // attribution marker supplies the mock DTO shape without making a new provenance claim.
 return {...record,status:"ACCEPTED",complianceStatus:"PASS",consentTier:"DISPLAY",reviewedAt:null,duplicateOfId:null,mediaUrl:null,
  attribution:{creatorName:"Local test fixture from public catalog",sourceUrl:record.sourceUrl,licenseType:"EXPLICIT_PERMISSION",consentDate:"2026-01-01T00:00:00Z"}};
}
describe.skipIf(!fixture)("official MCP SDK role recommendations using read-only public catalog snapshot",()=>{
 it("returns only relevant accepted IDs for 6 real role scenarios, explicitly handles no-match and broad-family",async()=>{
  const snapshot=JSON.parse(readFileSync(fixture!,"utf8")) as Record<string,{items:AcceptedRecord[]}>;
  spies.source=Object.values(snapshot).flatMap(group=>group.items.map(summary));
  expect(spies.source.length).toBeGreaterThanOrEqual(40);
  spies.search.mockImplementation(async(query:{q?:string;role?:string[];pageSize:number})=>{const rows=spies.source.filter(item=>(!query.role||query.role.includes(item.creatorRole))&&(!query.q||(item.title+" "+item.creatorRole+" "+item.stackTags.join(" ")+" "+item.styleTags.join(" ")).toLowerCase().includes(query.q.toLowerCase())));return {total:rows.length,items:rows.slice(0,query.pageSize)}});
  spies.list.mockImplementation(async(roles?:string[])=>spies.source.filter(item=>!roles||roles.includes(item.creatorRole)));
  const origin="https://mcp-fixture.example.test";
  const transport=new StreamableHTTPClientTransport(new URL(origin+"/api/mcp"),{fetch:async(input,init)=>handleMcpHttp(new Request(input,init),createServer,[origin])});
  const client=new Client({name:"catalog-role-fixture",version:"1"});
  const payload=async(name:string,args:Record<string,unknown>)=>{
   const result=await client.callTool({name,arguments:args});
   expect(result.isError).not.toBe(true);
   const parsed=JSON.parse((result.content as {text:string}[])[0].text);
   expect(JSON.stringify(parsed)).not.toContain("contentBlob");
   return parsed as {requestedRole:string|null;matchNote?:string|null;results?:{id:string;creatorRole:string;sourceUrl:string;reasons?:string[]}[];recommendations?:{id:string;creatorRole:string;sourceUrl:string;reasons:string[]}[]};
  };
  const cases=[
   ["Frontend","Frontend engineer with design systems","Frontend"],
   ["QA","QA engineer testing software",""],
   ["Product Designer","Product designer with web design experience","Designer"],
   ["Backend","Backend engineer with React familiarity","Backend"],
   ["Full Stack","Full stack engineer using React","Full Stack"],
   ["Mobile","Mobile developer with React Native","Mobile"],
  ] as const;
  try{
   await client.connect(transport);
   expect((await client.listTools()).tools).toHaveLength(4);
   for(const [role,resume,expected] of cases){
    const start=spies.list.mock.calls.length;
    const result=await payload("recommend_portfolios_for_resume",{resumeText:resume,limit:5});
    const search=await payload("search_portfolios",{role,limit:5});
    const natural=await payload("search_portfolios",{q:resume,limit:5});
    expect(natural.requestedRole).toBe(role);
    expect(result.requestedRole).toBe(role);
    const roleCalls=spies.list.mock.calls.slice(start).map(call=>call[0]);
    expect(roleCalls[0]).toEqual(expect.arrayContaining([role]));
    if(role==="Product Designer")expect(roleCalls[1]).toEqual(["Designer"]);
    expect(search.requestedRole).toBe(role);
    for(const output of [result.recommendations??[],search.results??[],natural.results??[]]){
     expect(new Set(output.map(x=>x.id)).size).toBe(output.length);
     expect(output.every(x=>spies.source.some(s=>s.id===x.id)&&x.creatorRole===expected&&Boolean(x.sourceUrl))).toBe(true);
     expect(output.length>0).toBe(Boolean(expected));
    }
    if(role==="Product Designer"){expect(result.matchNote).toContain("not verified");expect(result.recommendations?.every(x=>x.reasons.includes("ROLE_FAMILY_MATCH:Designer"))).toBe(true);}
    if(role==="QA")expect(result.matchNote).toContain("No matching approved");
   }
   const qaTitle=await payload("search_portfolios",{role:"Quality Assurance Engineer",limit:5});
   expect(qaTitle.requestedRole).toBe("QA");expect(qaTitle.results).toEqual([]);
   const named=spies.source.find(item=>item.creatorRole==="Frontend")!;
   const exactName=await payload("search_portfolios",{role:"Frontend",q:named.title,limit:5});
   expect(exactName.results?.map(item=>item.id)).toContain(named.id);
   expect(spies.search.mock.calls.at(-1)?.[0].q).toBe(named.title);
  }finally{await client.close()}
 });
});

describe("MCP role filtering precedes candidate bound",()=>{
 it("finds a synthetic rare QA role after 501 unrelated candidates",async()=>{
  const make=(id:string,creatorRole:string)=>summary({id,title:"Synthetic fixture",creatorRole,sourceUrl:"https://fixture.test/"+id,styleTags:[],stackTags:[],qualityLevel:"L3"});
  spies.source=[...Array.from({length:501},(_,i)=>make("frontend-"+i,"Frontend")),make("rare-qa","QA Engineer")];
  // Emulate the bounded DB query: if roles are omitted this QA item is outside 500 and disappears.
  spies.list.mockImplementation(async(roles?:string[])=>spies.source.filter(item=>!roles||roles.includes(item.creatorRole)).slice(0,500));
  const tool=TOOLS.find(item=>item.name==="recommend_portfolios_for_resume")!;
  const response=await tool.handler({resumeText:"QA engineer testing software products",limit:5});
  const result=JSON.parse(response.content[0].text) as {recommendations:{id:string}[]};
  expect(spies.list.mock.calls.at(-1)?.[0]).toContain("QA Engineer");
  expect(result.recommendations.map(item=>item.id)).toEqual(["rare-qa"]);
  // A low-curation exact specialist must not disappear behind 501 broader Designer references.
  spies.source=[...Array.from({length:501},(_,i)=>({...make("designer-"+i,"Designer"),qualityLevel:"L4" as const})),{...make("rare-product","Product Designer"),qualityLevel:"L2" as const}];
  const product=await tool.handler({resumeText:"Product designer looking for portfolio references",limit:5});
  const productResult=JSON.parse(product.content[0].text) as {recommendations:{id:string}[]};
  expect(spies.list.mock.calls.at(-1)?.[0]).toEqual(["Product Designer"]);
  expect(productResult.recommendations.map(item=>item.id)).toEqual(["rare-product"]);
 });
});
