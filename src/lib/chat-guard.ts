import { z } from "zod";
export const MAX_BODY = 32 * 1024;
export const MAX_RESPONSE = 64 * 1024;
export const ChatRequest = z.object({
  intent: z.enum(["search","advice"]).default("search"),
  allowProvider: z.boolean().default(false),
  messages: z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().trim().min(1).max(1500)}).strict()).min(1).max(12)
}).strict().refine(v=>v.messages.at(-1)?.role==="user","Last message must be user")
.refine(v=>v.messages.reduce((n,m)=>n+m.content.length,0)<=8000,"Conversation too long");
export type ChatMessage = z.infer<typeof ChatRequest>["messages"][number];
export class BodyLimitError extends Error {}
export async function readBoundedJSON(response: Request | Response, max: number):Promise<unknown>{
  const length=response.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw new BodyLimitError();
  const reader=response.body?.getReader();
  if(!reader)throw new Error("Empty body");
  const decoder=new TextDecoder("utf-8",{fatal:true});let total=0,text="";
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
      if(total>max){await reader.cancel().catch(()=>{});throw new BodyLimitError()}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();return JSON.parse(text) as unknown;
  }finally{reader.releaseLock()}
}
export function parseDailyCap(raw:string|undefined):number|null{
  if(!raw||!/^\d+$/.test(raw))return null;
  const n=Number(raw);return Number.isSafeInteger(n)&&n>=1&&n<=500?n:null;
}
const ProviderResponse=z.object({choices:z.array(z.object({message:z.object({content:z.string().trim().min(1).max(4000)})})).min(1).max(4)});
// Public beta permits only explicit free model IDs; an unset or paid model remains disabled.
export function isFreeChatModel(model:string|undefined):boolean{
  return Boolean(model&&(model==="openrouter/free"||/^[\w.-]+\/[\w.-]+:free$/.test(model)));
}
/** Reject common credential and contact patterns; this is not a comprehensive PII detector. */
export function containsSensitiveChatText(text:string):boolean{
  return /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)||
    /(?:\+?\d[\s().-]*){8,}/.test(text)||
    /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[\w-]{12,}|gh[pousr]_[\w-]{16,}|Bearer\s+[\w.-]{8,})\b/i.test(text)||
    /\b(?:api[_ -]?key|password|secret|token|DATABASE_URL)\s*[:=]\s*[^\s<]{4,}/i.test(text);
}
export async function providerReply(options:{allowProvider:boolean;apiKey?:string;model?:string;dailyCap:number|null;reserve:(cap:number)=>Promise<boolean>;messages:ChatMessage[];fetcher?:typeof fetch}):Promise<string|null>{
  const latest=options.messages.at(-1);
  if(!options.allowProvider||!options.apiKey||!isFreeChatModel(options.model)||!options.dailyCap||
    latest?.role!=="user"||containsSensitiveChatText(latest.content))return null;
  try{
    if(!await options.reserve(options.dailyCap))return null;
    const response=await (options.fetcher??fetch)("https://openrouter.ai/api/v1/chat/completions",{
      method:"POST",headers:{Authorization:`Bearer ${options.apiKey}`,"Content-Type":"application/json"},
      signal:AbortSignal.timeout(10_000),
      body:JSON.stringify({model:options.model,messages:[
        {role:"system",content:"Give concise general, original portfolio-building guidance. Never invent gallery results, ownership, ratings or links; do not clone content. Do not claim you searched. Do not emit tool calls or markup."},
        latest],max_tokens:512,temperature:0.4,provider:{allow_fallbacks:false,data_collection:"deny",zdr:true,max_price:{prompt:0,completion:0,request:0}}})
    });
    if(!response.ok)return null;
    const result=ProviderResponse.safeParse(await readBoundedJSON(response,MAX_RESPONSE));
    if(!result.success)return null;
    const text=result.data.choices[0].message.content;
    return /<\/?(?:tool_call|function_call|arg_key|arg_value)>/i.test(text)?null:text.slice(0,1200);
  }catch{return null}
}
