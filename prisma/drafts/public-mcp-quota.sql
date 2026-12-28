-- Additive staging draft only. Public MCP rate quotas separate from creator rights and paid AI.
CREATE TABLE "PublicMcpQuota" (
 "subject" text PRIMARY KEY, "minute" timestamptz NOT NULL, "minuteUsed" integer NOT NULL CHECK("minuteUsed">0),
 "day" date NOT NULL, "dayUsed" integer NOT NULL CHECK("dayUsed">0), "updatedAt" timestamptz NOT NULL
);
-- Delete rows unused for more than 2 days in an approved daily cleanup task.
