import { getPrivateMemberContext,memberRuntimeConfig } from "@/lib/member-auth";
export async function GET(){
 if(!memberRuntimeConfig())return new Response(null,{status:503});
 try{
  const member=await getPrivateMemberContext();if(!member)return new Response(null,{status:401});
  const {db,accountId,subject,service}=member;
  const profile=await db.user.findUnique({where:{id:subject},select:{name:true,email:true,emailVerified:true,createdAt:true,updatedAt:true}});
  const overview=await service.overview();
  const boards=await Promise.all(overview.boards.map(async board=>({...board,entries:await service.readOwnedEntries({boardId:board.id})})));
  const usage=await db.$queryRaw<{day:Date;used:number}[]>`SELECT "day","used" FROM "MemberAuditUsage" WHERE "accountId"=${accountId}::uuid ORDER BY "day"`;
  const entitlement=await db.$queryRaw<{plan:string;expiresAt:Date|null}[]>`SELECT "plan","expiresAt" FROM "MemberEntitlement" WHERE "accountId"=${accountId}::uuid`;
  const billing=process.env.PADDLE_WEBHOOK_ENABLED==="true"&&!memberRuntimeConfig()?.fixture?await db.$queryRaw`SELECT "providerId","status","expiresAt" FROM "MemberBillingSubscription" WHERE "accountId"=${accountId}::uuid`:[];
  return new Response(JSON.stringify({profile,boards,usage,entitlement,billing},null,2),{headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":"attachment; filename=foliomuse-account-data.json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return new Response(null,{status:503,headers:{"Cache-Control":"no-store"}});}
}
