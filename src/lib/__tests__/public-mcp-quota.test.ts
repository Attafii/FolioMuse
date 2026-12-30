import { describe,it,expect } from "vitest";
import { mcpProductionReady, normalizePublicMcpIp, reservePublicMcpWith, trustedPublicMcpIp } from "@/lib/public-mcp-quota";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const fixture=process.env.FOLIOMUSE_PGLITE_FIXTURE_MODULE;
const secret="fixture-secret-no-production-123456789";
describe("MCP public production quota",()=>{
 it("fails closed absent production readiness, trusted platform or secret",()=>{const config:NodeJS.ProcessEnv={NODE_ENV:"production",MCP_PUBLIC_LAUNCH_READY:"true",VERCEL:"1",DATABASE_URL:"synthetic",MCP_PUBLIC_RATE_SECRET:"a".repeat(32)};expect(mcpProductionReady(config)).toBe(true);expect(mcpProductionReady({...config,MCP_PUBLIC_RATE_SECRET:""})).toBe(false);expect(mcpProductionReady({...config,VERCEL:"0"})).toBe(false);expect(mcpProductionReady({...config,MCP_PUBLIC_LAUNCH_READY:"false"})).toBe(false);});
 it("normalizes IPv6 /64, mapped IPv4 and rejects malformed forwarded chains",()=>{expect(normalizePublicMcpIp("2001:db8:1:2::1")).toBe(normalizePublicMcpIp("2001:0db8:0001:0002::ffff"));expect(normalizePublicMcpIp("::ffff:192.0.2.4")).toBe("192.0.2.4");expect(normalizePublicMcpIp("192.0.2.4, 127.0.0.1")).toBeNull();});
 it("requires canonical Vercel forwarding, ignores arbitrary X-Forwarded-For and rejects chains",()=>{
  const req=(headers:Record<string,string>)=>new Request("https://example.test",{headers});
  expect(trustedPublicMcpIp(req({"x-forwarded-for":"192.0.2.7"}))).toBeNull();
  expect(trustedPublicMcpIp(req({"x-vercel-forwarded-for":"192.0.2.4","x-forwarded-for":"192.0.2.7"}))).toBe("192.0.2.4");
  expect(trustedPublicMcpIp(req({"x-vercel-forwarded-for":"192.0.2.4, 127.0.0.1"}))).toBeNull();
 });
});
interface Query{query<T>(sql:string,params?:unknown[]):Promise<{rows:T[]}>}
interface DB extends Query{exec(sql:string):Promise<unknown>;transaction<T>(work:(tx:Query)=>Promise<T>):Promise<T>;close():Promise<void>}
async function withDb(test:(db:DB, reserve:(ip:string)=>Promise<boolean>)=>Promise<void>){
 const {PGlite}=createRequire(import.meta.url)(fixture!) as {PGlite:new()=>DB};const db=new PGlite();
 try{
   await db.exec(readFileSync("prisma/drafts/public-mcp-quota.sql","utf8"));
   const reserve=(ip:string)=>reservePublicMcpWith(secret,ip,work=>db.transaction(async tx=>{
    await work(async(parts,...params)=>(await tx.query<{used:number}>(parts.reduce((s,p,i)=>s+(i?`$${i}`:"")+p,""),params)).rows);
   }));
   await test(db,reserve);
 }finally{await db.close();}
}
describe.skipIf(!fixture)("MCP actual PostgreSQL quota",()=>{
 it("caps concurrent normalized client requests and rolls back global increments on client rejection",()=>withDb(async(db,reserve)=>{
   const results=await Promise.all(Array.from({length:35},(_,i)=>reserve(`2001:db8:1:2::${i+1}`)));expect(results.filter(Boolean)).toHaveLength(30);
   const global=(await db.query<{dayUsed:number}>('SELECT "dayUsed" FROM "PublicMcpQuota" WHERE "subject"=\'global\'')).rows[0];expect(global.dayUsed).toBe(30);
   expect(await reserve("2001:db8:1:3::1")).toBe(true);
   const subjects=(await db.query<{subject:string}>('SELECT "subject" FROM "PublicMcpQuota"')).rows.map(x=>x.subject);expect(subjects.every(x=>x==="global"||/^[a-f0-9]{64}$/.test(x))).toBe(true);
 }),30000);
 it("does not create client rows or consume counters when global quota is exhausted",()=>withDb(async(db,reserve)=>{
   await db.exec(`INSERT INTO "PublicMcpQuota" VALUES ('global',date_trunc('minute',now()),300,(now() AT TIME ZONE 'UTC')::date,5000,now())`);
   const result=await Promise.all(Array.from({length:45},(_,i)=>reserve(`192.0.2.${i+1}`)));expect(result.every(x=>!x)).toBe(true);
   const rows=(await db.query<{subject:string,dayUsed:number}>('SELECT "subject","dayUsed" FROM "PublicMcpQuota"')).rows;
   expect(rows).toEqual([{subject:"global",dayUsed:5000}]);
 }),30000);
 it("removes at most 100 expired client rows per accepted request and preserves global state",()=>withDb(async(db,reserve)=>{
   await db.exec(`INSERT INTO "PublicMcpQuota" SELECT 'old-'||i,date_trunc('minute',now()-interval '3 days'),1,((now()-interval '3 days') AT TIME ZONE 'UTC')::date,1,now()-interval '3 days' FROM generate_series(1,150) i`);
   expect(await reserve("192.0.2.1")).toBe(true);
   let old=(await db.query<{n:number}>(`SELECT count(*)::int AS n FROM "PublicMcpQuota" WHERE "subject" LIKE 'old-%'`)).rows[0];expect(old.n).toBe(50);
   expect(await reserve("192.0.2.2")).toBe(true);
   old=(await db.query<{n:number}>(`SELECT count(*)::int AS n FROM "PublicMcpQuota" WHERE "subject" LIKE 'old-%'`)).rows[0];expect(old.n).toBe(0);
   const globals=(await db.query<{dayUsed:number}>(`SELECT "dayUsed" FROM "PublicMcpQuota" WHERE "subject"='global'`)).rows;expect(globals).toEqual([{dayUsed:2}]);
 }),30000);
});
