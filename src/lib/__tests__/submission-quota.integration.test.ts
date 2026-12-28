import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { reserveSubmissionQuotaWith } from "../submission-quota";

type EmbeddedDatabase = {
  exec(sql: string): Promise<unknown>;
  query<T>(sql: string, arguments_?: unknown[]): Promise<{ rows: T[] }>;
  close(): Promise<void>;
};
const fixture = process.env.FOLIOMUSE_PGLITE_FIXTURE_MODULE;

describe.skipIf(!fixture)("creator rights quota on embedded PostgreSQL", () => {
  it("checks real SQL caps, a shared bucket and recovery after the rolling window", async () => {
    if (!fixture) throw new Error("Set FOLIOMUSE_PGLITE_FIXTURE_MODULE to the isolated fixture module");
    const load = createRequire(import.meta.url);
    const { PGlite } = load(fixture) as { PGlite: new () => EmbeddedDatabase };
    const db = new PGlite();
    try {
      await db.exec(await readFile("prisma/drafts/rights-submission-quota.sql", "utf8"));
      const reserveSubmissionQuota = (key: string) => reserveSubmissionQuotaWith(key, async (parts, ...parameters) => {
        const sql = parts.map((part, i) => part + (i < parameters.length ? "$" + (i + 1) : "")).join("");
        return (await db.query<{ subject: string }>(sql, parameters)).rows;
      });
      const first = "a".repeat(64);
      const second = "b".repeat(64);
      expect((await Promise.all(Array.from({ length: 9 }, () => reserveSubmissionQuota(first)))).filter(Boolean))
        .toHaveLength(5);
      await expect(reserveSubmissionQuota(second)).resolves.toBe(true);

      // Fast-forward the synthetic bucket only, without altering system time.
      await db.query(`
        UPDATE "RightsSubmissionQuota"
        SET "hits" = (SELECT array_agg(hit - interval '11 minutes') FROM unnest("hits") AS hit)
        WHERE "subject" = $1
      `, [first]);
      await expect(reserveSubmissionQuota(first)).resolves.toBe(true);

      await db.query(`
        UPDATE "RightsSubmissionQuota"
        SET "hits" = array_fill(statement_timestamp() - interval '11 minutes', ARRAY[20])
        WHERE "subject" = $1
      `, [first]);
      await expect(reserveSubmissionQuota(first)).resolves.toBe(false);

      await db.query(`
        UPDATE "RightsSubmissionQuota"
        SET "hits" = array_fill(statement_timestamp() - interval '25 hours', ARRAY[20])
        WHERE "subject" = $1
      `, [first]);
      await expect(reserveSubmissionQuota(first)).resolves.toBe(true);
      const { rows } = await db.query<{ count: number }>(
        'SELECT cardinality("hits") AS count FROM "RightsSubmissionQuota" WHERE "subject" = $1',
        [first],
      );
      expect(rows).toEqual([{ count: 1 }]);
    } finally {
      await db.close();
    }
  }, 20_000);
});
