-- Unapplied staging draft. Preserve billing history and never infer successful payment from a redirect.
CREATE TABLE "MemberBillingCustomer" (
 "accountId" uuid PRIMARY KEY REFERENCES "MemberAccount"("id") ON DELETE RESTRICT,
 "customerId" text NOT NULL UNIQUE CHECK ("customerId" LIKE 'ctm_%')
);
CREATE TABLE "MemberBillingSubscription" (
 "providerId" text PRIMARY KEY CHECK ("providerId" LIKE 'sub_%'),
 "accountId" uuid NOT NULL REFERENCES "MemberAccount"("id") ON DELETE RESTRICT,
 "customerId" text NOT NULL,
 "lastOccurredAt" timestamptz, "lastEventId" text,
 "status" text NOT NULL DEFAULT 'pending', "expiresAt" timestamptz,
 "eligible" boolean NOT NULL DEFAULT false, "blocked" boolean NOT NULL DEFAULT false
);
CREATE INDEX ON "MemberBillingSubscription"("accountId");
CREATE TABLE "MemberBillingEvent" (
 "eventId" text PRIMARY KEY, "subscriptionId" text NOT NULL,
 "occurredAt" timestamptz NOT NULL,"receivedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "MemberBillingCheckout" (
 "id" uuid PRIMARY KEY, "accountId" uuid NOT NULL REFERENCES "MemberAccount"("id") ON DELETE RESTRICT,
 "priceId" text NOT NULL, "transactionId" text UNIQUE, "checkoutUrl" text,
 "status" text NOT NULL DEFAULT 'reserved' CHECK ("status" IN ('reserved','ready','completed','canceled','review')),
 "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "MemberBillingCheckout_one_open" ON "MemberBillingCheckout" ("accountId") WHERE "status" IN ('reserved','ready','review');
CREATE FUNCTION member_recompute_entitlement(a uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE expiry timestamptz;
BEGIN
 SELECT max("expiresAt") INTO expiry FROM "MemberBillingSubscription" WHERE "accountId"=a AND "eligible" AND NOT "blocked" AND "status"='active' AND "expiresAt">statement_timestamp();
 INSERT INTO "MemberEntitlement" ("accountId","plan","expiresAt") VALUES(a,CASE WHEN expiry IS NOT NULL THEN 'PRO' ELSE 'FREE' END,expiry)
 ON CONFLICT ("accountId") DO UPDATE SET "plan"=EXCLUDED."plan","expiresAt"=EXCLUDED."expiresAt";
END;
$$;
CREATE FUNCTION member_reserve_paddle_checkout(a uuid,c uuid,p text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM "MemberBillingSubscription" WHERE "accountId"=a AND "status" IN ('pending','active','trialing','past_due','paused')) THEN RETURN false; END IF;
 INSERT INTO "MemberBillingCheckout" ("id","accountId","priceId") VALUES(c,a,p) ON CONFLICT DO NOTHING;
 RETURN FOUND;
END;
$$;
CREATE FUNCTION member_bind_paddle_checkout(t text,s text,p text,customer text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE a uuid;
BEGIN
 SELECT "accountId" INTO a FROM "MemberBillingCheckout" WHERE "transactionId"=t AND "priceId"=p AND "status" IN ('ready','completed','review');
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
 INSERT INTO "MemberBillingCustomer" VALUES(a,customer) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM "MemberBillingCustomer" WHERE "accountId"=a AND "customerId"=customer) THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM "MemberBillingSubscription" WHERE "accountId"=a AND "providerId"<>s AND "status" IN ('pending','active','trialing','past_due','paused')) THEN RETURN false; END IF;
 INSERT INTO "MemberBillingSubscription" ("providerId","accountId","customerId") VALUES(s,a,customer) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM "MemberBillingSubscription" WHERE "providerId"=s AND "accountId"=a AND "customerId"=customer) THEN RETURN false; END IF;
 UPDATE "MemberBillingCheckout" SET "status"='completed' WHERE "transactionId"=t;
 RETURN true;
END;
$$;
CREATE FUNCTION member_apply_paddle_event(e text,s text,customer text,at_time timestamptz,state text,expiry timestamptz,event_eligible boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE a uuid; last_time timestamptz;
BEGIN
 SELECT "accountId" INTO a FROM "MemberBillingSubscription" WHERE "providerId"=s AND "customerId"=customer;
 IF NOT FOUND THEN RETURN 'unbound'; END IF;
 PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
 INSERT INTO "MemberBillingEvent" ("eventId","subscriptionId","occurredAt") VALUES(e,s,at_time) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 'duplicate'; END IF;
 SELECT "lastOccurredAt" INTO last_time FROM "MemberBillingSubscription" WHERE "providerId"=s;
 IF last_time IS NOT NULL AND (last_time>at_time OR (last_time=at_time AND event_eligible AND state='active')) THEN RETURN 'stale'; END IF;
 UPDATE "MemberBillingSubscription" SET "lastOccurredAt"=at_time,"lastEventId"=e,"status"=state,"expiresAt"=expiry,"eligible"=event_eligible WHERE "providerId"=s;
 PERFORM member_recompute_entitlement(a);
 RETURN 'applied';
END;
$$;
CREATE FUNCTION member_apply_paddle_adjustment(e text,s text,customer text,at_time timestamptz,adverse boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE a uuid;
BEGIN
 SELECT "accountId" INTO a FROM "MemberBillingSubscription" WHERE "providerId"=s AND "customerId"=customer;
 IF NOT FOUND THEN RETURN 'unbound'; END IF;
 PERFORM 1 FROM "MemberAccount" WHERE "id"=a FOR UPDATE;
 INSERT INTO "MemberBillingEvent" ("eventId","subscriptionId","occurredAt") VALUES(e,s,at_time) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 'duplicate'; END IF;
 -- Conservative: even stale adverse notices suspend that subscription until human reconciliation.
 IF adverse THEN UPDATE "MemberBillingSubscription" SET "blocked"=true WHERE "providerId"=s; END IF;
 PERFORM member_recompute_entitlement(a);
 RETURN 'applied';
END;
$$;
