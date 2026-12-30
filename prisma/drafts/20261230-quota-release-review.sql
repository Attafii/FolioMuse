-- REVIEW-ONLY additive release rehearsal, not an applied Prisma migration.
-- Before execution in real production: approve backup, inspect current schema and
-- role permissions, peer review and rehearse on a restored disposable database.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';

CREATE TABLE IF NOT EXISTS public."ChatDailyQuota" (
  "day" date PRIMARY KEY,
  "used" integer NOT NULL CHECK ("used" BETWEEN 1 AND 500),
  "minute" timestamptz NOT NULL,
  "minuteUsed" integer NOT NULL CHECK ("minuteUsed" BETWEEN 1 AND 10)
);
CREATE TABLE IF NOT EXISTS public."PublicMcpQuota" (
  "subject" text PRIMARY KEY,
  "minute" timestamptz NOT NULL, "minuteUsed" integer NOT NULL CHECK("minuteUsed">0),
  "day" date NOT NULL, "dayUsed" integer NOT NULL CHECK("dayUsed">0),
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS "PublicMcpQuota_updatedAt_idx" ON public."PublicMcpQuota" ("updatedAt");

-- IF NOT EXISTS is never treated as evidence of shape compatibility.
CREATE TEMP TABLE expected_chat_quota (
  "day" date PRIMARY KEY,
  "used" integer NOT NULL CHECK ("used" BETWEEN 1 AND 500),
  "minute" timestamptz NOT NULL,
  "minuteUsed" integer NOT NULL CHECK ("minuteUsed" BETWEEN 1 AND 10)
) ON COMMIT DROP;
CREATE TEMP TABLE expected_mcp_quota (
  "subject" text PRIMARY KEY,
  "minute" timestamptz NOT NULL, "minuteUsed" integer NOT NULL CHECK("minuteUsed">0),
  "day" date NOT NULL, "dayUsed" integer NOT NULL CHECK("dayUsed">0),
  "updatedAt" timestamptz NOT NULL
) ON COMMIT DROP;
DO $$
DECLARE pair record;
BEGIN
 FOR pair IN SELECT * FROM (VALUES
   ('public."ChatDailyQuota"'::regclass,'pg_temp.expected_chat_quota'::regclass),
   ('public."PublicMcpQuota"'::regclass,'pg_temp.expected_mcp_quota'::regclass)
 ) AS v(actual,expected)
 LOOP
  IF EXISTS (
    (SELECT attname,atttypid,atttypmod,attnotnull,atthasdef,attidentity,attgenerated FROM pg_attribute WHERE attrelid=pair.actual AND attnum>0 AND NOT attisdropped
     EXCEPT SELECT attname,atttypid,atttypmod,attnotnull,atthasdef,attidentity,attgenerated FROM pg_attribute WHERE attrelid=pair.expected AND attnum>0 AND NOT attisdropped)
    UNION ALL
    (SELECT attname,atttypid,atttypmod,attnotnull,atthasdef,attidentity,attgenerated FROM pg_attribute WHERE attrelid=pair.expected AND attnum>0 AND NOT attisdropped
     EXCEPT SELECT attname,atttypid,atttypmod,attnotnull,atthasdef,attidentity,attgenerated FROM pg_attribute WHERE attrelid=pair.actual AND attnum>0 AND NOT attisdropped)
  ) THEN RAISE EXCEPTION 'Unexpected quota columns on %',pair.actual; END IF;
  IF EXISTS (
    (SELECT contype,pg_get_constraintdef(oid,true),convalidated,condeferrable,condeferred FROM pg_constraint WHERE conrelid=pair.actual
     EXCEPT SELECT contype,pg_get_constraintdef(oid,true),convalidated,condeferrable,condeferred FROM pg_constraint WHERE conrelid=pair.expected)
    UNION ALL
    (SELECT contype,pg_get_constraintdef(oid,true),convalidated,condeferrable,condeferred FROM pg_constraint WHERE conrelid=pair.expected
     EXCEPT SELECT contype,pg_get_constraintdef(oid,true),convalidated,condeferrable,condeferred FROM pg_constraint WHERE conrelid=pair.actual)
  ) THEN RAISE EXCEPTION 'Unexpected quota constraints on %',pair.actual; END IF;
 END LOOP;
 IF NOT EXISTS (
  SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am a ON a.oid=c.relam
  WHERE i.indexrelid='public."PublicMcpQuota_updatedAt_idx"'::regclass AND i.indrelid='public."PublicMcpQuota"'::regclass
   AND i.indisvalid AND i.indisready AND NOT i.indisunique AND i.indnkeyatts=1 AND i.indnatts=1
   AND i.indpred IS NULL AND i.indexprs IS NULL AND a.amname='btree'
   AND pg_get_indexdef(i.indexrelid,1,true)='"updatedAt"'
 ) THEN RAISE EXCEPTION 'Unexpected MCP retention index'; END IF;
END $$;
COMMIT;
-- Rollback after successful application is feature-disable first. Retain quota history;
-- never drop or edit existing tables automatically. This script changes no gallery records.
