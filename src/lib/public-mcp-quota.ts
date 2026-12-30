import { createHmac } from "node:crypto";
import { isIP } from "node:net";
export function mcpProductionReady(env=process.env){return env.NODE_ENV!=="production"||(env.MCP_PUBLIC_LAUNCH_READY==="true"&&env.VERCEL==="1"&&Boolean(env.DATABASE_URL)&&Buffer.byteLength(env.MCP_PUBLIC_RATE_SECRET??"")>=32);}
export function normalizePublicMcpIp(ip:string):string|null{
 const version=isIP(ip);if(!version)return null;if(version===4)return ip;
 const normalized=new URL(`http://[${ip}]`).hostname.slice(1,-1).toLowerCase();
 const [left,right]=normalized.split("::");const l=left?left.split(":"):[],r=right?right.split(":"):[];const parts=right===undefined?l:[...l,...Array(Math.max(0,8-l.length-r.length)).fill("0"),...r];
 if(parts.length!==8)return null;
 if(parts.slice(0,5).every(p=>parseInt(p,16)===0)&&parseInt(parts[5],16)===65535){const hi=parseInt(parts[6],16),lo=parseInt(parts[7],16);return `${hi>>8}.${hi&255}.${lo>>8}.${lo&255}`;}
 return parts.slice(0,4).map(p=>parseInt(p,16).toString(16)).join(":")+"::/64";
}
/** Vercel's canonical forwarded header is protected from client spoofing; don't fall back to caller-provided chains. */
export function trustedPublicMcpIp(request:Request):string|null{
 const ip=request.headers.get("x-vercel-forwarded-for")?.trim();
 return ip&&isIP(ip)?ip:null;
}
type QuotaQuery=(parts:TemplateStringsArray,...params:unknown[])=>Promise<{used:number}[]>;
type QuotaTransaction=(work:(query:QuotaQuery)=>Promise<void>)=>Promise<void>;
class QuotaDenied extends Error{}
export async function reservePublicMcpWith(secret:string,ip:string,transaction:QuotaTransaction){
 const normalized=normalizePublicMcpIp(ip);if(!normalized||Buffer.byteLength(secret)<32)return false;
 const key=createHmac("sha256",secret).update(`foliomuse-public-mcp-v1\0${normalized}`).digest("hex");
 try{
  await transaction(async query=>{
   async function reserve(subject:string,minuteCap:number,dayCap:number){const rows=await query`
    INSERT INTO "PublicMcpQuota" ("subject","minute","minuteUsed","day","dayUsed","updatedAt")
    VALUES (${subject},date_trunc('minute',statement_timestamp()),1,(statement_timestamp() AT TIME ZONE 'UTC')::date,1,statement_timestamp())
    ON CONFLICT ("subject") DO UPDATE SET "minute"=EXCLUDED."minute","minuteUsed"=CASE WHEN "PublicMcpQuota"."minute"=EXCLUDED."minute" THEN "PublicMcpQuota"."minuteUsed"+1 ELSE 1 END,
    "day"=EXCLUDED."day","dayUsed"=CASE WHEN "PublicMcpQuota"."day"=EXCLUDED."day" THEN "PublicMcpQuota"."dayUsed"+1 ELSE 1 END,"updatedAt"=statement_timestamp()
    WHERE "PublicMcpQuota"."minute"<=EXCLUDED."minute" AND "PublicMcpQuota"."day"<=EXCLUDED."day"
     AND ("PublicMcpQuota"."minute"<>EXCLUDED."minute" OR "PublicMcpQuota"."minuteUsed"<${minuteCap})
     AND ("PublicMcpQuota"."day"<>EXCLUDED."day" OR "PublicMcpQuota"."dayUsed"<${dayCap})
    RETURNING "dayUsed" AS used`;
    return rows.length===1;
   }
   // Lock global capacity first. Either both reservations commit or neither does:
   // denied clients cannot consume the global allowance; exhausted global quota cannot create new client rows.
   if(!await reserve("global",300,5000)||!await reserve(key,30,500))throw new QuotaDenied();
   // Bounded indexed retention cleanup on accepted requests only; never delete the global lock row.
   await query`
    DELETE FROM "PublicMcpQuota" WHERE "subject" IN (
      SELECT "subject" FROM "PublicMcpQuota" WHERE "subject"<>'global'
      AND "updatedAt"<statement_timestamp()-interval '2 days'
      ORDER BY "updatedAt" LIMIT 100
    ) RETURNING "dayUsed" AS used`;
  });
  return true;
 }catch(error){if(error instanceof QuotaDenied)return false;throw error;}
}
export async function publicMcpAccess(request:Request):Promise<"allowed"|"limited"|"unavailable">{
 if(process.env.NODE_ENV!=="production")return "allowed";
 if(!mcpProductionReady())return "unavailable";
 const ip=trustedPublicMcpIp(request);if(!ip)return "unavailable";
 try{const {prisma}=await import("@/lib/prisma");return await reservePublicMcpWith(process.env.MCP_PUBLIC_RATE_SECRET!,ip,work=>prisma.$transaction(async tx=>{
  await work((parts,...args)=>tx.$queryRaw<{used:number}[]>(parts,...args));
 },{maxWait:3000,timeout:5000}))?"allowed":"limited";}catch{return "unavailable";}
}
