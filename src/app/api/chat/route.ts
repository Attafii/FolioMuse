import { NextResponse } from "next/server";
import { CurationServiceImpl } from "@/domain/curation/curation-service";
import { GalleryRepositoryPrisma, AuditRepositoryPrisma } from "@/persistence/gallery-repository-prisma";
import { ProvenanceRepositoryPrisma } from "@/persistence/provenance-repository-prisma";
import { checkRateLimit, getClientIp, RATE_LIMITS } from "@/lib/rate-limit";
import { GalleryQuerySchema } from "@/lib/gallery-query";
import { curationRating, curationLabel, requestedQualityLevels } from "@/lib/curation-rating";
import { ChatRequest, MAX_BODY, BodyLimitError, readBoundedJSON, parseDailyCap, providerReply, containsSensitiveChatText } from "@/lib/chat-guard";
import { reserveChatBudget } from "@/lib/chat-budget";

const roles: [RegExp,string][]=[
 [/\b(?:designer|design|ui|ux)\b/i,"Designer"],[/\b(?:frontend|front-end|react|vue|angular)\b/i,"Frontend"],
 [/\b(?:backend|back-end|node|python|java)\b/i,"Backend"],[/\bfull.?stack\b/i,"Full Stack"],
 [/\b(?:mobile|ios|android|flutter)\b/i,"Mobile"],[/\b(?:devops|infrastructure|cloud)\b/i,"DevOps"],
 [/\b(?:ai|ml|machine learning)\b/i,"AI/ML"],[/\b(?:data|analytics)\b/i,"Data"],
 [/\b(?:game|unity|unreal)\b/i,"Game Dev"],[/\b(?:security|cyber)\b/i,"Security"],[/\bphotograph(?:y|er)\b/i,"Photographer"],
 [/\barchitect\b/i,"Architect"],[/\bembedded\b/i,"Embedded"],[/\bmechanical\b/i,"Mechanical Engineer"],
 [/\b(?:finance|fintech)\b/i,"Finance"],[/\bmarket(?:ing|er)\b/i,"Marketer"]
];
const styles:[RegExp,string][]=[
 [/\bminimal(?:ist)?\b/i,"minimal"],[/\beditorial\b/i,"editorial"],[/\bbrutalist\b/i,"brutalist"],
 [/\b(?:dark|moody|atmospheric)\b/i,"dark-mode"],[/\b(?:colorful|vibrant|bright)\b/i,"colorful"],
 [/\b(?:clean|simple)\b/i,"clean"],[/\b(?:modern|contemporary)\b/i,"modern"],[/\b(?:creative|artistic)\b/i,"creative"]
];
async function search(message:string){
  const role=roles.find(([p])=>p.test(message))?.[1];
  const style=styles.find(([p])=>p.test(message))?.[1];
  const name=message.match(/\b(?:by|created by|from)\s+([^\s/<>][^/<>!?\r\n]{0,79})$/i)?.[1]?.trim();
  const quality=requestedQualityLevels(message);
  const query=name??(role||style||quality?"":message.trim().replace(/^(?:find|show me|search for|look for)\s+/i,"").replace(/\bportfolios?\b[.!?]?$/i,"").trim());
  if(!query&&!role&&!style&&!quality)return [];
  const parsed=GalleryQuerySchema.safeParse({q:query.slice(0,120),role:role?[role]:undefined,style:style?[style]:undefined,quality,page:1,pageSize:8,sort:"quality"});
  if(!parsed.success)return [];
  const service=new CurationServiceImpl(new GalleryRepositoryPrisma(),new AuditRepositoryPrisma(),new ProvenanceRepositoryPrisma(),{enqueueRebuild:async()=>{}});
  const result=await service.listAcceptedFiltered(parsed.data);
  return result.items.map(item=>({
    id:item.id,title:item.title,creatorName:item.attribution.creatorName,creatorRole:item.creatorRole,
    qualityLevel:item.qualityLevel,qualityLabel:curationLabel(item.qualityLevel),ratingKind:"EDITORIAL_CURATION",
    stars:curationRating(item.qualityLevel).score,starString:"★".repeat(curationRating(item.qualityLevel).score)+"☆".repeat(5-curationRating(item.qualityLevel).score),
    mediaUrl:item.mediaUrl,sourceUrl:item.attribution.sourceUrl,stackTags:item.stackTags,styleTags:item.styleTags,
    matchReason:[name&&"Creator search",role&&`Role: ${role}`,style&&`Style: ${style}`,quality&&"Requested quality",query&&!name&&"Matches search"].filter(Boolean).join(" · ")||"Matches selected filters"
  }));
}
const reply=(content:string,portfolios:unknown[]=[],status=200,headers?:HeadersInit)=>NextResponse.json({content,portfolios},{status,headers});
export async function POST(request:Request){
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return reply("Expected JSON.",[],415);
  let input:unknown;
  try{input=await readBoundedJSON(request,MAX_BODY)}catch(e){return reply(e instanceof BodyLimitError?"Request too large.":"Invalid JSON.",[],e instanceof BodyLimitError?413:400)}
  const parsed=ChatRequest.safeParse(input);
  if(!parsed.success)return reply("Send a shorter conversation ending with a user message.",[],400);
  const rate=checkRateLimit(`chat:${getClientIp(request).slice(0,128)}`,RATE_LIMITS.chat);
  if(!rate.success)return reply("Rate limit exceeded. Please try again later.",[],429,{"Retry-After":String(Math.max(1,Math.ceil((rate.resetAt-Date.now())/1000)))});
  const messages=parsed.data.messages;
  const last=messages[messages.length-1].content;
  const asksAdvice=parsed.data.intent==="advice";
  const question=last.toLowerCase().replace(/[.!?]+$/,"").trim();
  if(asksAdvice&&question==="what is foliomuse")return reply("FolioMuse is a curated gallery of real, attributed portfolio references. Discover approaches by profession, style and technology, then use the examples to build your own original portfolio.");
  if(asksAdvice&&question==="how does the curation rating work")return reply("Curation ratings record the editorial assessment of a reference, not visitor votes. The gallery prioritizes useful, original portfolios with verified attribution; a rating is not a new AI assessment.");
  let portfolios;
  try{portfolios=asksAdvice?[]:await search(last)}catch{return reply("Gallery search is temporarily unavailable. Please try browsing again later.",[],503)}
  if(portfolios.length)return reply(`Found ${portfolios.length} portfolios matching your search. Explore the attributed examples below for inspiration, not copying. Ratings reflect the recorded editorial curation level, not user reviews or a new assessment.`,portfolios);
  if(parsed.data.allowProvider&&containsSensitiveChatText(last))return reply("AI guidance was not performed because your submission appears to contain contact or credential information. Remove those details and try again. Gallery browsing remains available.");
  const guidance=await providerReply({allowProvider:parsed.data.allowProvider,apiKey:process.env.OPENROUTER_API_KEY,model:process.env.OPENROUTER_MODEL,
    dailyCap:parseDailyCap(process.env.CHAT_DAILY_CAP),reserve:reserveChatBudget,messages});
  if(asksAdvice)return reply(guidance?`General AI guidance: ${guidance}`:"AI guidance was not performed. Local portfolio tips: explain your role and the problem clearly; show your process and verifiable results; make your headings and primary action easy to scan. Browse the gallery for attributed examples. Try AI guidance again later.");
  return reply(guidance?`No matching gallery portfolios found. General AI guidance: ${guidance}`:"No matching portfolios found. Try a specific profession, style or creator name, or browse the gallery.");
}
