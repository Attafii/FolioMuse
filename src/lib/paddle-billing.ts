import { createHmac,timingSafeEqual } from "node:crypto";
import { z } from "zod";
const stamp=z.iso.datetime({offset:true}),eid=z.string().regex(/^evt_[A-Za-z0-9]+$/).max(100),sid=z.string().regex(/^sub_[A-Za-z0-9]+$/).max(100),cid=z.string().regex(/^ctm_[A-Za-z0-9]+$/).max(100);
const subscription=z.object({event_id:eid,event_type:z.enum(["subscription.created","subscription.updated","subscription.activated","subscription.canceled","subscription.paused","subscription.resumed","subscription.past_due","subscription.trialing"]),occurred_at:stamp,data:z.object({transaction_id:z.string().regex(/^txn_[A-Za-z0-9]+$/).optional(),id:sid,customer_id:cid,status:z.enum(["active","trialing","past_due","paused","canceled"]),current_billing_period:z.object({ends_at:stamp}).nullable(),items:z.array(z.object({quantity:z.number().int().positive(),price:z.object({id:z.string().max(100)})})).max(50)})});
const adjustment=z.object({event_id:eid,event_type:z.enum(["adjustment.created","adjustment.updated"]),occurred_at:stamp,data:z.object({subscription_id:sid.nullable(),customer_id:cid,transaction_id:z.string().regex(/^txn_[A-Za-z0-9]+$/),action:z.string().max(50),status:z.string().max(50)})});
export function verifyPaddleEvent(raw:string,signature:string,secret:string,now=Date.now()){
 if(secret.length<24||Buffer.byteLength(raw)>65536||signature.length>1024)throw new Error("Invalid signature");
 const parts=signature.split(";").map(x=>x.trim().split("=")),timestamps=parts.filter(p=>p[0]==="ts").map(p=>p[1]);
 if(timestamps.length!==1||!/^\d{10}$/.test(timestamps[0])||Math.abs(now-Number(timestamps[0])*1000)>30000)throw new Error("Invalid signature");
 const expected=createHmac("sha256",secret).update(`${timestamps[0]}:${raw}`).digest();
 if(!parts.filter(p=>p[0]==="h1"&&/^[a-fA-F0-9]{64}$/.test(p[1]??"")).some(p=>timingSafeEqual(expected,Buffer.from(p[1],"hex"))))throw new Error("Invalid signature");
 return z.union([subscription,adjustment]).parse(JSON.parse(raw));
}
export type PaddleEvent=ReturnType<typeof verifyPaddleEvent>;
type Reconcile=(event:PaddleEvent,eligible:boolean)=>Promise<string>;
export async function processPaddleEvent(raw:string,signature:string,secret:string,prices:ReadonlySet<string>,reconcile:Reconcile,now=Date.now()){
 const event=verifyPaddleEvent(raw,signature,secret,now);
 const eligible="items" in event.data&&event.data.items.length===1&&event.data.items[0].quantity===1&&prices.has(event.data.items[0].price.id);
 return reconcile(event,eligible);
}
export async function reconcilePaddleWith(event:PaddleEvent,eligible:boolean,query:(parts:TemplateStringsArray,...values:unknown[])=>Promise<{result:string}[]>){
 if("subscription_id" in event.data){
   if(!event.data.subscription_id)return "ignored";
   const adverse=(event.data.action==="refund"&&event.data.status==="approved")||(["chargeback","chargeback_warning"].includes(event.data.action)&&event.data.status!=="rejected");
   const rows=await query`SELECT member_apply_paddle_adjustment(${event.event_id},${event.data.subscription_id},${event.data.customer_id},${new Date(event.occurred_at)}::timestamptz,${adverse}) AS result`;
   if(!rows[0])throw new Error("Billing unavailable");return rows[0].result;
 }
 if(eligible&&event.event_type==="subscription.created"&&event.data.transaction_id){await query`SELECT CASE WHEN member_bind_paddle_checkout(${event.data.transaction_id},${event.data.id},${event.data.items[0].price.id},${event.data.customer_id}) THEN 'bound' ELSE 'unbound' END AS result`;}
 const rows=await query`SELECT member_apply_paddle_event(${event.event_id},${event.data.id},${event.data.customer_id},${new Date(event.occurred_at)}::timestamptz,${event.data.status},${event.data.current_billing_period?new Date(event.data.current_billing_period.ends_at):null}::timestamptz,${eligible}) AS result`;
 if(!rows[0])throw new Error("Billing unavailable");return rows[0].result;
}
