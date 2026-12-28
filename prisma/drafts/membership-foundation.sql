-- Draft only. Apply to isolated staging after auth/provider review. Never drop on rollback.
CREATE TABLE "MemberAccount" (
  "id" uuid PRIMARY KEY, "issuer" text NOT NULL CHECK (length("issuer") BETWEEN 1 AND 300),
  "subject" text NOT NULL CHECK (length("subject") BETWEEN 1 AND 300),
  UNIQUE ("issuer", "subject")
);
CREATE TABLE "MemberEntitlement" (
  "accountId" uuid PRIMARY KEY REFERENCES "MemberAccount"("id") ON DELETE CASCADE,
  "plan" text NOT NULL CHECK ("plan" IN ('FREE', 'PRO')), "expiresAt" timestamptz,
  CHECK ("plan" <> 'PRO' OR "expiresAt" IS NOT NULL)
);
CREATE TABLE "MemberBoard" (
  "id" uuid PRIMARY KEY, "accountId" uuid NOT NULL REFERENCES "MemberAccount"("id") ON DELETE CASCADE,
  "title" text NOT NULL CHECK (length("title") BETWEEN 1 AND 120), "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON "MemberBoard"("accountId");
CREATE TABLE "MemberBoardEntry" (
  "boardId" uuid NOT NULL REFERENCES "MemberBoard"("id") ON DELETE CASCADE,
  "itemId" text NOT NULL CHECK (length("itemId") BETWEEN 1 AND 128),
  "note" text NOT NULL CHECK (length("note") <= 2000), PRIMARY KEY ("boardId", "itemId")
);
CREATE TABLE "MemberAuditUsage" (
  "accountId" uuid NOT NULL REFERENCES "MemberAccount"("id") ON DELETE CASCADE,
  "day" date NOT NULL, "used" integer NOT NULL CHECK ("used" BETWEEN 1 AND 10), PRIMARY KEY ("accountId", "day")
);
-- No anonymous grants, client plan writes, share tokens or checkout. Database role remains backend-only.
-- Entitlement updates and all member writes must lock MemberAccount first in the same transaction.
CREATE FUNCTION member_plan(a uuid) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN EXISTS(SELECT 1 FROM "MemberEntitlement" WHERE "accountId"=a AND "plan"='PRO' AND "expiresAt">statement_timestamp()) THEN 'PRO' ELSE 'FREE' END;
$$;
CREATE FUNCTION member_create_board(a uuid, b uuid, t text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF (SELECT count(*) FROM "MemberBoard" WHERE "accountId"=a) >= (CASE member_plan(a) WHEN 'PRO' THEN 30 ELSE 3 END) THEN RETURN false; END IF;
  INSERT INTO "MemberBoard" ("id", "accountId", "title") VALUES (b,a,t);
  RETURN true;
END;
$$;
CREATE FUNCTION member_put_entry(a uuid, b uuid, i text, n text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM "MemberBoard" WHERE "id"=b AND "accountId"=a) THEN RETURN false; END IF;
  -- Existing entries remain editable/retrievable after downgrade; only growth is limited.
  IF NOT EXISTS(SELECT 1 FROM "MemberBoardEntry" WHERE "boardId"=b AND "itemId"=i)
    AND (SELECT count(*) FROM "MemberBoardEntry" WHERE "boardId"=b) >= (CASE member_plan(a) WHEN 'PRO' THEN 200 ELSE 50 END) THEN RETURN false; END IF;
  INSERT INTO "MemberBoardEntry" ("boardId", "itemId", "note") VALUES (b,i,n)
    ON CONFLICT ("boardId", "itemId") DO UPDATE SET "note"=EXCLUDED."note";
  RETURN true;
END;
$$;
CREATE FUNCTION member_reserve_audit(a uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO "MemberAuditUsage" AS usage ("accountId","day","used") VALUES(a, (statement_timestamp() AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT ("accountId","day") DO UPDATE SET "used"=usage."used"+1
    WHERE usage."used" < CASE member_plan(a) WHEN 'PRO' THEN 10 ELSE 1 END;
  RETURN FOUND;
END;
$$;
