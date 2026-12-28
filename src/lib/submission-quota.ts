import { createHmac } from "node:crypto";
import type { RateLimiter } from "@/lib/anti-abuse";

type Reserve = (key: string) => Promise<boolean>;

/** Only a keyed pseudonym reaches storage; raw addresses are not persisted. */
export function createDurableSubmissionRateLimiter(
  secret: string | undefined,
  reserve: Reserve,
): RateLimiter {
  return {
    async allow(ip) {
      if (!secret || Buffer.byteLength(secret) < 32) throw new Error("Quota unavailable");
      const key = createHmac("sha256", secret).update("folio-rights-v1\0").update(ip).digest("hex");
      return reserve(key);
    },
  };
}

/** One atomic row mutation shared by claims and removals, across instances. */
export async function reserveSubmissionQuota(key: string): Promise<boolean> {
  if (!process.env.DATABASE_URL) throw new Error("Quota unavailable");
  const { prisma } = await import("@/lib/prisma");
  return reserveSubmissionQuotaWith(key, (parts, ...values) =>
    prisma.$queryRaw<{ subject: string }[]>(parts, ...values));
}

type QuotaQuery = (parts: TemplateStringsArray, ...values: unknown[]) => Promise<{ subject: string }[]>;

export async function reserveSubmissionQuotaWith(key: string, query: QuotaQuery): Promise<boolean> {
  const rows = await query`
    INSERT INTO "RightsSubmissionQuota" ("subject", "hits", "updatedAt")
    VALUES (${key}, ARRAY[statement_timestamp()], statement_timestamp())
    ON CONFLICT ("subject") DO UPDATE SET
      "hits" = ARRAY(
        SELECT hit.ts FROM unnest("RightsSubmissionQuota"."hits") AS hit(ts)
        WHERE hit.ts > statement_timestamp() - interval '24 hours'
      ) || statement_timestamp(),
      "updatedAt" = statement_timestamp()
    WHERE (
      SELECT count(*) FROM unnest("RightsSubmissionQuota"."hits") AS hit(ts)
      WHERE hit.ts > statement_timestamp() - interval '10 minutes'
    ) < 5 AND (
      SELECT count(*) FROM unnest("RightsSubmissionQuota"."hits") AS hit(ts)
      WHERE hit.ts > statement_timestamp() - interval '24 hours'
    ) < 20
    RETURNING "subject"
  `;
  return rows.length === 1;
}
