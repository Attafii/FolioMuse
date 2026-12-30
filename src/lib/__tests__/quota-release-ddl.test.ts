import {describe,it,expect} from "vitest";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
const fixture=process.env.FOLIOMUSE_PGLITE_FIXTURE_MODULE;
interface DB {exec(sql:string):Promise<unknown>;query<T>(sql:string,params?:unknown[]):Promise<{rows:T[]}>;close():Promise<void>}
const script=()=>readFileSync("prisma/drafts/20261230-quota-release-review.sql","utf8");
describe.skipIf(!fixture)("review-only quota DDL rehearsal",()=>{
 it("is additive, idempotent, preserves existing rows and unrelated tables",async()=>{
  const {PGlite}=createRequire(import.meta.url)(fixture!) as {PGlite:new()=>DB};const db=new PGlite();
  try{
   await db.exec("CREATE TABLE gallery_sentinel(id text PRIMARY KEY); INSERT INTO gallery_sentinel VALUES ('preserve');");
   await db.exec(script());
   await db.exec('INSERT INTO "ChatDailyQuota" VALUES ((now() AT TIME ZONE \'UTC\')::date,3,date_trunc(\'minute\',now()),1); INSERT INTO "PublicMcpQuota" VALUES (\'global\',date_trunc(\'minute\',now()),2,(now() AT TIME ZONE \'UTC\')::date,2,now());');
   await db.exec(script());
   expect((await db.query<{id:string}>("SELECT id FROM gallery_sentinel")).rows).toEqual([{id:"preserve"}]);
   expect((await db.query<{used:number}>('SELECT "used" FROM "ChatDailyQuota"')).rows).toEqual([{used:3}]);
   expect((await db.query<{dayUsed:number}>('SELECT "dayUsed" FROM "PublicMcpQuota"')).rows).toEqual([{dayUsed:2}]);
  }finally{await db.close()}
 },30000);
 it("rejects mismatched existing quota shape and rolls back newly created other table",async()=>{
  const {PGlite}=createRequire(import.meta.url)(fixture!) as {PGlite:new()=>DB};const db=new PGlite();
  try{
   await db.exec('CREATE TABLE "ChatDailyQuota" ("day" date PRIMARY KEY,"wrong" integer);');
   await expect(db.exec(script())).rejects.toThrow(/Unexpected quota columns/);
   await db.exec("ROLLBACK");
   const rows=(await db.query<{relation:string|null}>('SELECT to_regclass(\'public."PublicMcpQuota"\')::text AS relation')).rows;
   expect(rows).toEqual([{relation:null}]);
  }finally{await db.close()}
 },30000);
});
