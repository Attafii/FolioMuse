import { isIP } from "node:net";
import { authIngressAllowed,getMemberAuth,memberRuntimeConfig } from "@/lib/member-auth";
const postPaths=new Set(["/sign-up/email","/sign-in/email","/sign-out","/send-verification-email","/request-password-reset","/reset-password"]);
const getPaths=new Set(["/get-session","/verify-email","/reset-password"]);
const unavailable=()=>Response.json({error:"Authentication unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
async function handle(request:Request){
 const cfg=memberRuntimeConfig();if(!cfg)return unavailable();
 const path=new URL(request.url).pathname.slice("/api/auth".length);
 if(!(request.method==="POST"?postPaths:getPaths).has(path))return new Response(null,{status:404});
 try{
   const ip=cfg.fixture?"127.0.0.1":request.headers.get("x-forwarded-for");
   if(!ip||!isIP(ip))return unavailable();
   if(request.method==="POST"&&!await authIngressAllowed(ip))return Response.json({error:"Try again later"},{status:429,headers:{"Retry-After":"86400"}});
   const safeHeaders=new Headers(request.headers);safeHeaders.set("x-forwarded-for",ip);
   let checked=new Request(request.url,{method:request.method,headers:safeHeaders});
   if(request.method==="POST"){
    const declared=Number(request.headers.get("content-length")??0);if(declared>16384)return new Response(null,{status:413});
    const reader=request.body?.getReader();const chunks:Uint8Array[]=[];let size=0;
    if(reader){while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();return new Response(null,{status:413});}chunks.push(value);}}
    const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
    if(cfg.fixture && ["/sign-up/email","/sign-in/email","/send-verification-email","/request-password-reset"].includes(path)){
      let input:unknown;try{input=JSON.parse(new TextDecoder().decode(bytes));}catch{return new Response(null,{status:400});}
      if(!input||typeof input!=="object"||!("email" in input)||typeof input.email!=="string"||!input.email.toLowerCase().endsWith(".invalid"))return Response.json({error:"Fixture email required"},{status:400});
    }
    checked=new Request(request.url,{method:"POST",headers:safeHeaders,body:bytes});
   }
   return (await getMemberAuth()).auth.handler(checked);
 }catch{return unavailable();}
}
export const GET=handle;export const POST=handle;
