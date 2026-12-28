-- Additive, unapplied. Review and rehearse in a disposable Postgres database.
CREATE TABLE "RightsSubmissionQuota" (
  "subject" text PRIMARY KEY CHECK ("subject" ~ '^[a-f0-9]{64}$'),
  "hits" timestamptz[] NOT NULL CHECK (cardinality("hits") BETWEEN 1 AND 20),
  "updatedAt" timestamptz NOT NULL
);
CREATE INDEX "RightsSubmissionQuota_updatedAt_idx" ON "RightsSubmissionQuota" ("updatedAt");

-- Schedule deletion of inactive pseudonyms, at least daily (not run here):
-- DELETE FROM "RightsSubmissionQuota" WHERE "updatedAt" < now() - interval '24 hours';
