import { randomUUID } from "node:crypto";
import { getPrivateMemberContext,memberRuntimeConfig } from "@/lib/member-auth";
import { checkoutInterval,createPaddleTransaction,paddleCheckoutConfig,reconcilePaddleTransaction } from "@/lib/paddle-checkout";
const privateJson=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
 const cfg=paddleCheckoutConfig(),auth=memberRuntimeConfig();if(!cfg||!auth||auth.fixture)return privateJson({error:"Checkout not available"},503);
 if(request.headers.get("origin")!==auth.baseURL)return new Response(null,{status:403});
 const interval=checkoutInterval.safeParse(new URL(request.url).searchParams.get("interval"));if(!interval.success)return new Response(null,{status:400});
 const member=await getPrivateMemberContext();if(!member)return new Response(null,{status:401});
 const {db,accountId}=member,id=randomUUID(),priceId=cfg.prices[interval.data];
 const review=()=>privateJson({error:"Existing checkout requires review"},409);
 try{
   if((await member.service.overview()).plan==="PRO")return privateJson({error:"Already subscribed"},409);
   const [prior]=await db.$queryRaw<{id:string;transactionId:string|null;checkoutUrl:string|null;priceId:string;createdAt:Date;status:string}[]>`SELECT "id","transactionId","checkoutUrl","priceId","createdAt","status" FROM "MemberBillingCheckout" WHERE "accountId"=${accountId}::uuid AND "status" IN ('reserved','ready','review') ORDER BY "createdAt" DESC LIMIT 1`;
   if(prior){
      if(!prior.transactionId){ // An uncertain provider creation can never auto-trigger a duplicate purchase.
        if(Date.now()-prior.createdAt.getTime()>600000)await db.$executeRaw`UPDATE "MemberBillingCheckout" SET "status"='review' WHERE "id"=${prior.id}::uuid AND "status"='reserved'`;
        return review();
      }
      const expired=Date.now()-prior.createdAt.getTime()>30*60*1000,retire=expired||prior.priceId!==priceId;
      const providerStatus=await reconcilePaddleTransaction(cfg,prior.transactionId,prior.id,retire);
      if(providerStatus==="ready"&&!retire&&prior.checkoutUrl){const u=new URL(prior.checkoutUrl),expected=new URL(cfg.checkoutUrl);if(u.origin!==expected.origin||u.pathname!==expected.pathname||u.searchParams.get("_ptxn")!==prior.transactionId)return review();return privateJson({checkoutUrl:u.href});}
      if(providerStatus!=="canceled")return review();
      await db.$executeRaw`UPDATE "MemberBillingCheckout" SET "status"='canceled' WHERE "id"=${prior.id}::uuid AND "status" IN ('reserved','ready','review')`;
   }
   const [reservation]=await db.$queryRaw<{accepted:boolean}[]>`SELECT member_reserve_paddle_checkout(${accountId}::uuid,${id}::uuid,${priceId}) AS accepted`;
   if(!reservation?.accepted)return review();
   const [customer]=await db.$queryRaw<{customerId:string}[]>`SELECT "customerId" FROM "MemberBillingCustomer" WHERE "accountId"=${accountId}::uuid`;
   const checkout=await createPaddleTransaction(cfg,priceId,id,fetch,customer?.customerId);
   await db.$executeRaw`UPDATE "MemberBillingCheckout" SET "transactionId"=${checkout.transactionId},"checkoutUrl"=${checkout.checkoutUrl},"status"='ready' WHERE "id"=${id}::uuid AND "accountId"=${accountId}::uuid AND "status"='reserved'`;
   return privateJson({checkoutUrl:checkout.checkoutUrl});
 }catch{return privateJson({error:"Checkout temporarily unavailable; existing reservation will be reconciled before retry"},503);}
}
