import {describe,it,expect,vi,beforeEach,afterEach} from "vitest";
const spies=vi.hoisted(()=>({search:vi.fn(),reserve:vi.fn()}));
vi.mock("@/domain/curation/curation-service",()=>({CurationServiceImpl:class{listAcceptedFiltered=spies.search}}));
vi.mock("@/persistence/gallery-repository-prisma",()=>({GalleryRepositoryPrisma:class{},AuditRepositoryPrisma:class{}}));
vi.mock("@/persistence/provenance-repository-prisma",()=>({ProvenanceRepositoryPrisma:class{}}));
vi.mock("@/lib/chat-budget",()=>({reserveChatBudget:spies.reserve}));
import { POST } from "../route";
const req=(value:unknown)=>new Request("https://example.test/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(value)});
describe("chat route privacy and explicit intent",()=>{
 beforeEach(()=>{spies.search.mockReset().mockResolvedValue({items:[],total:0});spies.reserve.mockReset().mockResolvedValue(true);
 vi.stubEnv("OPENROUTER_API_KEY","synthetic");vi.stubEnv("OPENROUTER_MODEL","fixture/model:free");vi.stubEnv("CHAT_DAILY_CAP","10");});
 afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()});
 it("never sends pasted advice or chat history to the provider without opt-in",async()=>{
  const fetcher=vi.spyOn(globalThis,"fetch").mockRejectedValue(Error("Should not call"));
  const res=await POST(req({intent:"advice",messages:[{role:"user",content:"Analyze my section: find examples and show recommendations"}]}));
  expect(res.status).toBe(200);expect(spies.search).not.toHaveBeenCalled();expect(spies.reserve).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
  expect((await res.json()).content).toContain("not performed");
 });
 it("blocks detected secrets and provides a useful local response when unconfigured",async()=>{
  const fetcher=vi.spyOn(globalThis,"fetch").mockRejectedValue(Error("Should not call"));
  const sensitive=await POST(req({intent:"advice",allowProvider:true,messages:[{role:"user",content:"Contact person@example.test"}]}));
  expect((await sensitive.json()).content).toContain("Remove those details");
  vi.stubEnv("CHAT_DAILY_CAP","");
  const unavailable=await POST(req({intent:"advice",allowProvider:true,messages:[{role:"user",content:"How do I structure a project?"}]}));
  expect((await unavailable.json()).content).toContain("Local portfolio tips");
  expect(spies.reserve).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
 });
 it("does not substitute external AI when an exact role has no gallery matches",async()=>{
  const fetcher=vi.spyOn(globalThis,"fetch").mockRejectedValue(Error("Should not call"));
  spies.reserve.mockResolvedValue(false);
  const res=await POST(req({intent:"search",allowProvider:true,messages:[{role:"user",content:"Find a frontend portfolio"}]}));
  expect(res.status).toBe(200);expect(spies.search).toHaveBeenCalledOnce();expect(spies.reserve).not.toHaveBeenCalled();expect(fetcher).not.toHaveBeenCalled();
  expect((await res.json()).content).toContain("No matching portfolios");
 });
});
