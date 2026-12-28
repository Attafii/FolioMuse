import { describe,expect,it } from "vitest";
import { createHmac,randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { processPaddleEvent,reconcilePaddleWith,verifyPaddleEvent } from "@/lib/paddle-billing";
const secret="synthetic-paddle-secret-only-123456789";
const now=Date.now(), future=new Date(now+86400000).toISOString();
function payload(event_id:string,occurred_at:string,status="active",price="pri_fixture") {return JSON.stringify({event_id,event_type:"subscription.updated",occurred_at,data:{id:"sub_fixture",customer_id:"ctm_fixture",status,current_billing_period:{ends_at:future},items:[{quantity:1,price:{id:price}}]}});}
function signature(raw:string,at=now){const ts=Math.floor(at/1000);return `ts=${ts};h1=${createHmac("sha256",secret).update(`${ts}:${raw}`).digest("hex")}`;}
describe("Paddle signature verification",()=>{it("accepts exact raw payload and rejects tamper, invalid signature and expired signature",()=>{const raw=payload("evt_one",new Date(now).toISOString());expect(verifyPaddleEvent(raw,signature(raw),secret,now).event_id).toBe("evt_one");expect(()=>verifyPaddleEvent(raw+" ",signature(raw),secret,now)).toThrow();expect(()=>verifyPaddleEvent(raw,signature(raw,now-60000),secret,now)).toThrow();});});
const fixture=process.env.FOLIOMUSE_PGLITE_FIXTURE_MODULE;
interface DB {exec(sql:string):Promise<unknown>;query<T>(sql:string,params?:unknown[]):Promise<{rows:T[]}>;close():Promise<void>}
describe.skipIf(!fixture)("Paddle durable event reconciliation",()=>{it("deduplicates, rejects stale grants, preserves boards, and ignores unbound subscriptions",async()=>{const {PGlite}=createRequire(import.meta.url)(fixture!) as {PGlite:new()=>DB};const db=new PGlite();try{for(const file of ["membership-foundation.sql","member-billing-paddle.sql"])await db.exec(readFileSync(`prisma/drafts/${file}`,"utf8"));const a=randomUUID(),board=randomUUID();await db.query('INSERT INTO "MemberAccount" VALUES($1,\'fixture\',\'a\')',[a]);await db.query('SELECT member_create_board($1,$2,\'My board\')',[a,board]);const apply=(raw:string)=>processPaddleEvent(raw,signature(raw),secret,new Set(["pri_fixture"]),(e,eligible)=>reconcilePaddleWith(e,eligible,async(parts,...values)=>(await db.query<{result:string}[]>(parts.reduce((s,p,i)=>s+(i?`$${i}`:"")+p,""),values)).rows.flat()),now);const first=payload("evt_first",new Date(now).toISOString());expect(await apply(first)).toBe("unbound");await db.query('INSERT INTO "MemberBillingSubscription" ("providerId","accountId","customerId") VALUES(\'sub_fixture\',$1,\'ctm_fixture\')',[a]);expect(await apply(first)).toBe("applied");expect(await apply(first)).toBe("duplicate");expect((await db.query('SELECT member_plan($1)',[a])).rows).toEqual([{member_plan:"PRO"}]);const cancel=payload("evt_cancel",new Date(now+1000).toISOString(),"canceled");expect(await apply(cancel)).toBe("applied");expect(await apply(payload("evt_late",new Date(now-1000).toISOString()))).toBe("stale");expect((await db.query('SELECT member_plan($1)',[a])).rows).toEqual([{member_plan:"FREE"}]);expect((await db.query('SELECT "id" FROM "MemberBoard" WHERE "accountId"=$1',[a])).rows).toEqual([{id:board}]);expect(await apply(payload("evt_price",new Date(now+2000).toISOString(),"active","pri_other"))).toBe("applied");expect((await db.query('SELECT member_plan($1)',[a])).rows).toEqual([{member_plan:"FREE"}]);}finally{await db.close();}},30000);});


describe.skipIf(!fixture)("Paddle historical checkout and adverse lifecycle",()=>{
 it("binds one verified customer, replaces canceled checkout and subscriptions, and blocks adverse events while preserving data",async()=>{
 const {PGlite}=createRequire(import.meta.url)(fixture!) as {PGlite:new()=>DB};const db=new PGlite();try{
 for(const file of ["membership-foundation.sql","member-billing-paddle.sql"])await db.exec(readFileSync(`prisma/drafts/${file}`,"utf8"));
 const a=randomUUID(),b=randomUUID(),old=randomUUID(),first=randomUUID(),next=randomUUID();
 await db.query('INSERT INTO "MemberAccount" VALUES($1,\'fixture\',\'one\'),($2,\'fixture\',\'two\')',[a,b]);
 const reserve=async(id:string,acct=a)=>(await db.query('SELECT member_reserve_paddle_checkout($1,$2,\'pri_fixture\')',[acct,id])).rows[0];
 expect(await reserve(old)).toEqual({member_reserve_paddle_checkout:true});expect(await reserve(first)).toEqual({member_reserve_paddle_checkout:false});
 await db.query('UPDATE "MemberBillingCheckout" SET "status"=\'canceled\' WHERE "id"=$1',[old]);expect(await reserve(first)).toEqual({member_reserve_paddle_checkout:true});
 await db.query('UPDATE "MemberBillingCheckout" SET "transactionId"=\'txn_first\',"status"=\'ready\' WHERE "id"=$1',[first]);
 const query=async(parts:TemplateStringsArray,...values:unknown[])=>(await db.query<{result:string}>(parts.reduce((s,p,i)=>s+(i?`$${i}`:"")+p,""),values)).rows;
 const apply=(raw:string)=>processPaddleEvent(raw,signature(raw),secret,new Set(["pri_fixture"]),(e,eligible)=>reconcilePaddleWith(e,eligible,query),now);
 const evt=(eid:string,sub:string,at:number,state:string,transaction?:string,customer="ctm_fixture",quantity=1)=>JSON.stringify({event_id:eid,event_type:transaction?"subscription.created":"subscription.updated",occurred_at:new Date(now+at).toISOString(),data:{id:sub,customer_id:customer,status:state,transaction_id:transaction,current_billing_period:{ends_at:future},items:[{quantity,price:{id:"pri_fixture"}}]}});
 expect(await apply(evt("evt_bind","sub_first",0,"active","txn_first"))).toBe("applied");
 expect(await apply(evt("evt_mismatch","sub_first",1,"active",undefined,"ctm_other"))).toBe("unbound");
 expect(await reserve(next)).toEqual({member_reserve_paddle_checkout:false});
 expect(await apply(evt("evt_cancel","sub_first",100,"canceled"))).toBe("applied");expect(await reserve(next)).toEqual({member_reserve_paddle_checkout:true});
 await db.query('UPDATE "MemberBillingCheckout" SET "transactionId"=\'txn_next\',"status"=\'ready\' WHERE "id"=$1',[next]);
 expect(await apply(evt("evt_wrongqty","sub_next",200,"active","txn_next","ctm_fixture",2))).toBe("unbound");
 expect(await apply(evt("evt_wrongcust","sub_next",200,"active","txn_next","ctm_other"))).toBe("unbound");
 expect(await apply(evt("evt_bindnext","sub_next",200,"active","txn_next"))).toBe("applied");
 expect(await apply(evt("evt_old","sub_first",300,"canceled"))).toBe("applied");expect((await db.query('SELECT member_plan($1)',[a])).rows).toEqual([{member_plan:"PRO"}]);
 const adj=JSON.stringify({event_id:"evt_chargeback",event_type:"adjustment.created",occurred_at:new Date(now+400).toISOString(),data:{subscription_id:"sub_next",customer_id:"ctm_fixture",transaction_id:"txn_next",action:"chargeback",status:"approved"}});
 expect(await apply(adj)).toBe("applied");expect(await apply(adj)).toBe("duplicate");expect((await db.query('SELECT member_plan($1)',[a])).rows).toEqual([{member_plan:"FREE"}]);
 expect(await apply(evt("evt_lateractive","sub_next",500,"active"))).toBe("applied");expect((await db.query('SELECT member_plan($1)',[a])).rows).toEqual([{member_plan:"FREE"}]);
 }finally{await db.close();}},30000);
});
