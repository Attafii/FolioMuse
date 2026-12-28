/** Private CLI only; no web route, no public evidence, no auto-connected DB. */
import { createInterface } from "node:readline/promises";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";

async function run() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Private interactive terminal required.");
  const url = process.env.RIGHTS_REVIEW_DATABASE_URL;
  if (!url) throw new Error("Set only the dedicated reviewer database connection.");
  const db = new PrismaClient({adapter:new PrismaNeon({connectionString:url})});
  const rl = createInterface({input:process.stdin,output:process.stdout});
  try {
    const action = process.argv[2];
    if (action === "queue") {
      const rows = await db.$queryRaw`
        SELECT 'claim' AS kind,id,"itemId","submittedAt" AS "submittedAt" FROM "OwnershipClaim"
        WHERE status IN ('PENDING','UNDER_REVIEW')
        UNION ALL
        SELECT 'removal',r.id,r."itemId",r."requestedAt" FROM "RemovalRecord" r
        WHERE r.status='REQUESTED' AND NOT EXISTS (SELECT 1 FROM "RightsReviewDecision" d WHERE d.kind='removal' AND d."receiptId"=r.id)
        ORDER BY "submittedAt" ASC LIMIT 50`;
      console.log(JSON.stringify(rows,null,2));
      return;
    }
    const kind=process.argv[3], id=process.argv[4];
    if ((kind!=="claim"&&kind!=="removal")||!id||id.length>200) throw new Error("Usage: queue | inspect|accept|reject claim|removal RECEIPT");
    if (action==="inspect") {
      if ((await rl.question("Private evidence will be displayed in this terminal only. Type SHOW: ")).trim()!=="SHOW") return;
      // JSON encoding escapes controls; evidence is untrusted, not instructions.
      const rows=kind==="claim"
        ?await db.$queryRaw`SELECT id,"itemId",status,"claimantName","claimantContact","submittedAt" FROM "OwnershipClaim" WHERE id=${id}`
        :await db.$queryRaw`SELECT id,"itemId",status,"requestedBy",reason,"requestedAt" FROM "RemovalRecord" WHERE id=${id}`;
      console.log(JSON.stringify(rows,null,2)); return;
    }
    if(action!=="accept"&&action!=="reject") throw new Error("Unknown action.");
    const rationale=(await rl.question("Record the verified decision rationale (12-2000 characters, no private evidence): ")).trim();
    if(rationale.length<12||rationale.length>2000) throw new Error("Rationale length invalid.");
    if ((await rl.question(`Type ${action.toUpperCase()} to confirm the independently reviewed ${kind} ${id}: `)).trim()!==action.toUpperCase()) return;
    await db.$queryRaw`SELECT review_creator_rights(${kind},${id},${action},${rationale})`;
    console.log("Review recorded. Accepted requests are effective and referencing pattern signals marked stale.");
  }finally{rl.close();await db.$disconnect();}
}
run().catch(()=>{console.error("Review unavailable or invalid. Verify reviewer permissions and pending receipt; no private details logged.");process.exitCode=1;});
