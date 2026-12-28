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
export async function providerReply(options:{allowProvider:boolean;apiKey?:string;model?:string;dailyCap:number|null;reserve:(cap:number)=>Promise<boolean>;messages:ChatMessage[];fetcher?:typeof fetch}):Promise<string|null>{
  if(!options.allowProvider||!options.apiKey||!options.model||!options.dailyCap)return null;
  try{
    if(!await options.reserve(options.dailyCap))return null;
    const response=await (options.fetcher??fetch)("https://openrouter.ai/api/v1/chat/completions",{
      method:"POST",headers:{Authorization:`Bearer ${options.apiKey}`,"Content-Type":"application/json"},
      signal:AbortSignal.timeout(10_000),
      body:JSON.stringify({model:options.model,messages:[
        {role:"system",content:"Give concise general, original portfolio-building guidance. Never invent gallery results, ownership, ratings or links; do not clone content. Do not claim you searched. Do not emit tool calls or markup."},
        ...options.messages],max_tokens:512,temperature:0.4})
    });
    if(!response.ok)return null;
    const result=ProviderResponse.safeParse(await readBoundedJSON(response,MAX_RESPONSE));
    if(!result.success)return null;
    const text=result.data.choices[0].message.content;
    return /<\/?(?:tool_call|function_call|arg_key|arg_value)>/i.test(text)?null:text.slice(0,1200);
  }catch{return null}
}
