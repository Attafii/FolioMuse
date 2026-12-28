-- Review-only additive quota migration. Do not apply to production without explicit approval.
CREATE TABLE "ChatDailyQuota" (
  "day" date PRIMARY KEY,
  "used" integer NOT NULL CHECK ("used" BETWEEN 1 AND 500),
  "minute" timestamptz NOT NULL,
  "minuteUsed" integer NOT NULL CHECK ("minuteUsed" BETWEEN 1 AND 10)
);
