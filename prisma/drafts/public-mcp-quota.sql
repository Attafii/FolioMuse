-- Additive staging draft only. Public MCP rate quotas separate from creator rights and paid AI.
CREATE TABLE "PublicMcpQuota" (
 "subject" text PRIMARY KEY, "minute" timestamptz NOT NULL, "minuteUsed" integer NOT NULL CHECK("minuteUsed">0),
 "day" date NOT NULL, "dayUsed" integer NOT NULL CHECK("dayUsed">0), "updatedAt" timestamptz NOT NULL
);
CREATE INDEX "PublicMcpQuota_updatedAt_idx" ON "PublicMcpQuota" ("updatedAt");
-- Accepted requests clean at most 100 expired client rows; add an approved daily cleanup for idle periods.
