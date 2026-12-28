import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { ProvenanceRepositoryPrisma } from "@/persistence/provenance-repository-prisma";
const runtime = vi.hoisted(()=>({ query:vi.fn() }));
vi.mock("@/lib/prisma",()=>({prisma:{$queryRaw:runtime.query}}));
import { createClaimPost } from "@/app/api/gallery/items/[id]/claims/handler";
import { createRemovalPost } from "@/app/api/gallery/items/[id]/removal-request/handler";
import { isPrivateTelemetry } from "../member-telemetry";

type Db = { exec(sql:string):Promise<unknown>;query<T>(sql:string,params?:unknown[]):Promise<{rows:T[]}>;close():Promise<void> };
const fixture=process.env.FOLIOMUSE_PGLITE_FIXTURE_MODULE;
describe("creator rights telemetry",()=>{
  it("keeps both private submission endpoints out of telemetry",()=>{
    expect(isPrivateTelemetry("https://example.invalid/api/gallery/items/fixture/claims")).toBe(true);
    expect(isPrivateTelemetry("/api/gallery/items/fixture/removal-request")).toBe(true);
  });
});
describe.skipIf(!fixture)("private rights operator with actual PostgreSQL",()=>{
  it("accepts private forms, rejects unauthorized review and records decisions atomically",async()=>{
    if(!fixture) throw new Error("Fixture required");
    const {PGlite}=createRequire(import.meta.url)(fixture) as {PGlite:new()=>Db};
    const db=new PGlite();
    try{
      await db.exec(`
        CREATE TABLE "OwnershipClaim"(id text PRIMARY KEY,"itemId" text,"claimantName" text,"claimantContact" text,status text DEFAULT 'PENDING',"submittedAt" timestamptz DEFAULT now(),"createdAt" timestamptz DEFAULT now(),"resolvedAt" timestamptz,"resolvedBy" text,resolution text);
        CREATE TABLE "RemovalRecord"(id text PRIMARY KEY,"itemId" text,status text DEFAULT 'REQUESTED',"requestedBy" text,reason text,"requestedAt" timestamptz DEFAULT now(),"effectiveAt" timestamptz,"completedAt" timestamptz,"createdAt" timestamptz DEFAULT now());
        CREATE TABLE "PatternSignal"(id text PRIMARY KEY,"derivedFromItemIds" text[],"staleSince" timestamptz,"rebuildState" text);
        INSERT INTO "PatternSignal" VALUES ('signal-a',ARRAY['item-a'],NULL,'ACTIVE'),('signal-b',ARRAY['item-b'],NULL,'ACTIVE');
        CREATE ROLE test_web; CREATE ROLE test_reviewer; CREATE ROLE test_intake_owner NOLOGIN;
      `);
      await db.exec(await readFile("prisma/drafts/rights-review-operator.sql","utf8"));
      await db.exec(`
                GRANT SELECT (id,status,"itemId","requestedAt") ON "RemovalRecord" TO test_web;
        GRANT USAGE,CREATE ON SCHEMA public TO test_intake_owner;
        GRANT INSERT (id,"itemId","claimantName","claimantContact",status,"submittedAt","createdAt") ON "OwnershipClaim" TO test_intake_owner;
        GRANT INSERT (id,"itemId","requestedBy",reason,status,"requestedAt","createdAt") ON "RemovalRecord" TO test_intake_owner;
        ALTER FUNCTION submit_creator_claim(text,text,text,text) OWNER TO test_intake_owner;
        ALTER FUNCTION submit_creator_removal(text,text,text,text) OWNER TO test_intake_owner;
        REVOKE CREATE ON SCHEMA public FROM test_intake_owner;
        GRANT EXECUTE ON FUNCTION submit_creator_claim(text,text,text,text),submit_creator_removal(text,text,text,text) TO test_web;
        GRANT SELECT,UPDATE ON "OwnershipClaim","RemovalRecord","PatternSignal" TO test_reviewer;
        GRANT INSERT ON "RemovalRecord","RightsReviewDecision" TO test_reviewer;
        GRANT SELECT ON "RightsReviewDecision" TO test_reviewer;
        GRANT EXECUTE ON FUNCTION review_creator_rights(text,text,text,text) TO test_reviewer;
        SET ROLE test_web;
      `);
      const verifier=async()=>true, limiter={allow:async()=>true};
      runtime.query.mockImplementation(async(parts:TemplateStringsArray,...values:unknown[])=>{
        const sql=parts.map((part,i)=>part+(i<values.length?"$"+(i+1):"")).join("");
        return (await db.query(sql,values)).rows;
      });
      const repo = new ProvenanceRepositoryPrisma();
      const claim=createClaimPost(input=>repo.filePublicOwnershipClaim(input),verifier,limiter);
      const removal=createRemovalPost(input=>repo.filePublicRemovalRequest(input),verifier,limiter);
      const post=(body:unknown)=>new Request("https://example.invalid",{method:"POST",headers:{"content-type":"application/json","x-turnstile-token":"synthetic"},body:JSON.stringify(body)});
      const c=await claim(post({itemId:"item-a",claimantName:"Fixture claim",claimantContact:"private@example.invalid"}),{params:Promise.resolve({id:"item-a"})});
      const r=await removal(post({itemId:"item-b",requestedBy:"Fixture requester",reason:"Private fixture evidence"}),{params:Promise.resolve({id:"item-b"})});
      expect(c.status).toBe(202);expect(r.status).toBe(202);
      const claimReceipt=await c.json(); expect(claimReceipt).toEqual({id:expect.any(String),status:"PENDING"});
      const removalReceipt=await r.json(); expect(removalReceipt).toEqual({id:expect.any(String),status:"REQUESTED"});
      expect((await db.query('SELECT status FROM "RemovalRecord"')).rows).toEqual([{status:"REQUESTED"}]);
      await expect(db.query("SELECT review_creator_rights($1,$2,$3,$4)",["claim",claimReceipt.id,"accept","Verified independently"])).rejects.toThrow();
            await expect(db.query('SELECT * FROM "RightsReviewDecision"')).rejects.toThrow();
      await expect(db.query('SELECT "claimantContact" FROM "OwnershipClaim"')).rejects.toThrow();
      await expect(db.query('SELECT "claimantName" FROM "OwnershipClaim"')).rejects.toThrow();
      await expect(db.query('SELECT "requestedBy",reason FROM "RemovalRecord"')).rejects.toThrow();
      await expect(db.query('UPDATE "RemovalRecord" SET status=$1 WHERE id=$2',['EFFECTIVE',removalReceipt.id])).rejects.toThrow();
      await db.exec("RESET ROLE; SET ROLE test_reviewer;");
      await db.query("SELECT review_creator_rights($1,$2,$3,$4)",["removal",removalReceipt.id,"reject","Evidence insufficient"]);
      await expect(db.query("SELECT review_creator_rights($1,$2,$3,$4)",["removal",removalReceipt.id,"accept","Second pending request"])).rejects.toThrow();
      await db.query("SELECT review_creator_rights($1,$2,$3,$4)",["claim",claimReceipt.id,"accept","Verified independently"]);
      await expect(db.query("SELECT review_creator_rights($1,$2,$3,$4)",["claim",claimReceipt.id,"reject","Second pending request"])).rejects.toThrow();
      const decisions=await db.query('SELECT "receiptId",decision,reviewer FROM "RightsReviewDecision" ORDER BY kind');
      expect(decisions.rows).toEqual([{receiptId:claimReceipt.id,decision:"accept",reviewer:"test_reviewer"},{receiptId:removalReceipt.id,decision:"reject",reviewer:"test_reviewer"}]);
      expect((await db.query('SELECT "itemId",status FROM "RemovalRecord" ORDER BY "itemId"')).rows).toEqual([{itemId:"item-a",status:"EFFECTIVE"},{itemId:"item-b",status:"REQUESTED"}]);
      expect((await db.query('SELECT id,"rebuildState" FROM "PatternSignal" ORDER BY id')).rows).toEqual([{id:"signal-a",rebuildState:"STALE_PENDING_REBUILD"},{id:"signal-b",rebuildState:"ACTIVE"}]);
    }finally{await db.close();}
  },20000);
});
