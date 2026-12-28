-- Additive, unapplied. Reviewer-only privileges must be granted separately.
CREATE TABLE "RightsReviewDecision" (
  "kind" text NOT NULL CHECK ("kind" IN ('claim','removal')),
  "receiptId" text NOT NULL,
  "itemId" text NOT NULL,
  "decision" text NOT NULL CHECK ("decision" IN ('accept','reject')),
  "reviewer" text NOT NULL,
  "rationale" text NOT NULL CHECK (length("rationale") BETWEEN 12 AND 2000),
  "decidedAt" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("kind", "receiptId")
);
REVOKE ALL ON "RightsReviewDecision" FROM PUBLIC;

-- SECURITY INVOKER: no privilege elevation. All writes/reads require the
-- authenticated operator's separately restricted database privileges.
CREATE FUNCTION review_creator_rights(p_kind text, p_id text, p_decision text, p_rationale text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE target_item text; target_status text; reviewed_removal text;
BEGIN
  IF p_kind NOT IN ('claim','removal') OR p_decision NOT IN ('accept','reject')
    OR p_rationale IS NULL OR length(trim(p_rationale)) NOT BETWEEN 12 AND 2000 THEN
    RAISE EXCEPTION 'Invalid review decision';
  END IF;
  IF p_kind = 'claim' THEN
    SELECT "itemId", "status" INTO target_item, target_status FROM "OwnershipClaim" WHERE id=p_id FOR UPDATE;
    IF NOT FOUND OR target_status NOT IN ('PENDING','UNDER_REVIEW') THEN RAISE EXCEPTION 'Claim not pending'; END IF;
    UPDATE "OwnershipClaim" SET "status"=CASE WHEN p_decision='accept' THEN 'ACCEPTED' ELSE 'REJECTED' END,
      "resolvedAt"=now(), "resolvedBy"=current_user, "resolution"=trim(p_rationale) WHERE id=p_id;
    IF p_decision='accept' THEN
      reviewed_removal := 'reviewed-claim-' || p_id;
      INSERT INTO "RemovalRecord" (id,"itemId","status","requestedBy","reason","requestedAt","effectiveAt","createdAt")
      VALUES (reviewed_removal,target_item,'EFFECTIVE',current_user,'Reviewed ownership claim accepted',now(),now(),now());
    END IF;
  ELSE
    SELECT "itemId", "status" INTO target_item, target_status FROM "RemovalRecord" WHERE id=p_id FOR UPDATE;
    IF NOT FOUND OR target_status <> 'REQUESTED' THEN RAISE EXCEPTION 'Removal not pending'; END IF;
    IF p_decision='accept' THEN
      UPDATE "RemovalRecord" SET "status"='EFFECTIVE',"effectiveAt"=now() WHERE id=p_id;
    END IF;
  END IF;
  -- A rejected removal retains REQUESTED evidence; its unique private audit
  -- decision closes the queue item without inventing a public removal state.
  INSERT INTO "RightsReviewDecision" ("kind","receiptId","itemId","decision","reviewer","rationale")
  VALUES (p_kind,p_id,target_item,p_decision,current_user,trim(p_rationale));
  IF p_decision='accept' THEN
    UPDATE "PatternSignal" SET "staleSince"=COALESCE("staleSince",now()),"rebuildState"='STALE_PENDING_REBUILD'
    WHERE target_item=ANY("derivedFromItemIds");
  END IF;
  RETURN target_item;
END $$;
REVOKE ALL ON FUNCTION review_creator_rights(text,text,text,text) FROM PUBLIC;

-- Public app gets EXECUTE only, not direct writes to evidence tables.
-- Function owner must be a separate NOLOGIN role with narrowly scoped INSERT
-- grants; revoke PUBLIC execute immediately when the draft is applied.
CREATE FUNCTION submit_creator_claim(p_id text,p_item text,p_name text,p_contact text)
RETURNS TABLE (id text,status text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
  IF length(p_id) NOT BETWEEN 1 AND 200 OR length(p_item) NOT BETWEEN 1 AND 200 OR length(trim(p_name)) NOT BETWEEN 1 AND 200 OR length(trim(p_contact)) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Invalid intake';
  END IF;
  INSERT INTO "OwnershipClaim" (id,"itemId","claimantName","claimantContact",status,"submittedAt","createdAt")
    VALUES (p_id,p_item,trim(p_name),trim(p_contact),'PENDING',now(),now());
  RETURN QUERY SELECT p_id,'PENDING'::text;
END $$;
REVOKE ALL ON FUNCTION submit_creator_claim(text,text,text,text) FROM PUBLIC;

CREATE FUNCTION submit_creator_removal(p_id text,p_item text,p_name text,p_reason text)
RETURNS TABLE (id text,status text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
  IF length(p_id) NOT BETWEEN 1 AND 200 OR length(p_item) NOT BETWEEN 1 AND 200 OR length(trim(p_name)) NOT BETWEEN 1 AND 200 OR length(trim(p_reason)) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Invalid intake';
  END IF;
  INSERT INTO "RemovalRecord" (id,"itemId","requestedBy",reason,status,"requestedAt","createdAt")
    VALUES (p_id,p_item,trim(p_name),trim(p_reason),'REQUESTED',now(),now());
  RETURN QUERY SELECT p_id,'REQUESTED'::text;
END $$;
REVOKE ALL ON FUNCTION submit_creator_removal(text,text,text,text) FROM PUBLIC;
