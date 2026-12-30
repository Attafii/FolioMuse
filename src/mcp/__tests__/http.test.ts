import { describe,it,expect,vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
vi.mock("../data",()=>({
 USAGE_NOTE:"Reference & derive only. Never copy.",
 searchAcceptedFiltered:vi.fn(async()=>({total:1,items:[{id:"fixture-1",title:"Sample",creatorRole:"Designer",qualityLevel:"L4",status:"ACCEPTED",complianceStatus:"PASS",duplicateOfId:null,consentTier:"DISPLAY",attribution:{creatorName:"Fixture",sourceUrl:"https://example.test"},styleTags:[],stackTags:[],mediaUrl:null}]})),
 getPortfolioReference:vi.fn(async()=>null),getAggregatedPatterns:vi.fn(async()=>[]),listAcceptedSummaries:vi.fn(async()=>[]),matchResumeToSummaries:vi.fn(()=>[])
}));
import { createServer } from "../server-factory";
import { handleMcpHttp } from "../http";
import { searchAcceptedFiltered } from "../data";
const origin="https://mcp.example.test";
const endpoint=origin+"/api/mcp";
const invoke=(request:Request)=>handleMcpHttp(request,createServer,[origin]);
describe("stateless official MCP SDK HTTP",()=>{
 it("negotiates initialize, tools/list, and calls actual shared schema",async()=>{
  const transport=new StreamableHTTPClientTransport(new URL(endpoint),{fetch:async(input,init)=>invoke(new Request(input,init))});
  const client=new Client({name:"test-fixture",version:"1"});
  try{
   await client.connect(transport);
   expect(client.getServerVersion()?.name).toBe("foliomuse-mcp");
   const listed=await client.listTools();
   expect(listed.tools.map(t=>t.name).sort()).toEqual(["get_portfolio_reference","list_section_patterns","recommend_portfolios_for_resume","search_portfolios"]);
   const result=await client.callTool({name:"search_portfolios",arguments:{q:"designer",limit:1}});
   expect(result.isError).not.toBe(true);
   expect(JSON.stringify(result)).toContain("fixture-1");
   const count=vi.mocked(searchAcceptedFiltered).mock.calls.length;
   try{const invalid=await client.callTool({name:"search_portfolios",arguments:{limit:500}});expect(invalid.isError).toBe(true)}catch{/* SDK may report schema error as JSON-RPC */}
   expect(vi.mocked(searchAcceptedFiltered).mock.calls.length).toBe(count);
  }finally{await client.close()}
 });
 it("rejects untrusted origin/host, oversized and batch requests",async()=>{
   const make=(headers:HeadersInit,body:string)=>new Request(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json, text/event-stream",...headers},body});
   expect((await invoke(make({origin:"https://untrusted.test"},"{}"))).status).toBe(403);
   expect((await invoke(make({host:"untrusted.test"},"{}"))).status).toBe(403);
   expect((await invoke(make({},'x'.repeat(65537)))).status).toBe(413);
   expect((await invoke(make({},"[]"))).status).toBe(400);
   expect((await invoke(new Request(endpoint))).status).toBe(405);
 });
});
