import { prisma } from "@/lib/prisma";
/** Durable global budget; a failed attempt still reserves capacity, never retries automatically. */
export async function reserveChatBudget(cap:number):Promise<boolean>{
  if(!Number.isInteger(cap)||cap<1||cap>500)return false;
  try{
    const rows=await prisma.$queryRaw<{used:number}[]>`
      INSERT INTO "ChatDailyQuota" ("day","used","minute","minuteUsed")
      VALUES ((now() AT TIME ZONE 'UTC')::date,1,date_trunc('minute',now()),1)
      ON CONFLICT ("day") DO UPDATE SET "used"="ChatDailyQuota"."used"+1,
      "minute"=excluded."minute",
      "minuteUsed"=CASE WHEN "ChatDailyQuota"."minute"=excluded."minute" THEN "ChatDailyQuota"."minuteUsed"+1 ELSE 1 END
      WHERE "ChatDailyQuota"."used"<${cap} AND
        ("ChatDailyQuota"."minute"<>excluded."minute" OR "ChatDailyQuota"."minuteUsed"<10)
      RETURNING "used"
    `;
    return rows.length===1;
  }catch{return false}
}
