import { describe, expect, it } from "vitest";
import { effectivePlan } from "../contracts";
import { createMembershipService } from "@/lib/membership-service";
import { createMembershipStore } from "@/persistence/membership-store";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const modulePath = process.env.FOLIOMUSE_PGLITE_FIXTURE_MODULE;
interface FixtureDB { exec(sql: string): Promise<unknown>; query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>; close(): Promise<void> }
interface Module { PGlite: new () => FixtureDB }
describe("membership policy", () => {
  it("expires Pro without losing account data", () => {
    const now = new Date("2026-12-28T00:00:00Z");
    expect(effectivePlan({ plan: "PRO", expiresAt: now }, now)).toBe("FREE");
    expect(effectivePlan({ plan: "PRO", expiresAt: new Date(now.getTime()+1) }, now)).toBe("PRO");
    expect(effectivePlan({ plan: "PRO", expiresAt: null }, now)).toBe("FREE");
  });
});
describe.skipIf(!modulePath)("isolated PostgreSQL membership", () => {
  it("enforces account ownership, final slot, plan spoofing, downgrade and finite usage", async () => {
    const { PGlite } = createRequire(import.meta.url)(modulePath!) as Module;
    const db = new PGlite();
    try {
      await db.exec(readFileSync("prisma/drafts/membership-foundation.sql", "utf8"));
      const a = randomUUID(), b = randomUUID();
      await db.query('INSERT INTO "MemberAccount" VALUES ($1, $2, $3), ($4, $2, $5)', [a,"fixture", "a", b,"b"]);
      const store = createMembershipStore(async <T>(parts: TemplateStringsArray, ...values: unknown[]) => (await db.query<T>(parts.reduce((sql, part, i) => sql + (i ? `$${i}` : "") + part,""), values)).rows);
      const user = (subject: string) => createMembershipService(async () => ({ issuer: "fixture", subject }), store);
      const owner = user("a"), outsider = user("b");
      await expect(createMembershipService(async () => null, store).overview()).rejects.toThrow("SIGN_IN_REQUIRED");
      await expect(user("unknown").overview()).rejects.toThrow("ACCOUNT_UNAVAILABLE");
      await expect(owner.createBoard({ title: "Spoof", plan:"PRO", userId:b })).rejects.toThrow();
      const board = await owner.createBoard({ title: "Research" });
      await owner.createBoard({ title: "Second" });
      const slots = await Promise.allSettled(Array.from({length:8}, (_, i) => owner.createBoard({ title: `Slot ${i}` })));
      expect(slots.filter(r => r.status === "fulfilled")).toHaveLength(1);
      expect((await owner.overview()).boards).toHaveLength(3);
      await owner.putEntry({ boardId:board.id, itemId:"fixture-portfolio", note:"My own note" });
      await expect(outsider.readOwnedEntries({ boardId: board.id })).rejects.toThrow("LIMIT_OR_NOT_FOUND");
      await expect(outsider.putEntry({ boardId: board.id, itemId:"fixture-portfolio", note:"bad" })).rejects.toThrow("LIMIT_OR_NOT_FOUND");
      await owner.reserveAudit();
      await expect(owner.reserveAudit()).rejects.toThrow("LIMIT_OR_NOT_FOUND");
      await db.query('INSERT INTO "MemberEntitlement" VALUES ($1, $2, now()+interval \'1 day\')',[a,"PRO"]);
      expect((await owner.overview()).plan).toBe("PRO");
      const fourth = await owner.createBoard({title:"Pro research"});
      await owner.putEntry({boardId:fourth.id,itemId:"fixture-other",note:"My retained note"});
      for(let n=0;n<9;n++) await owner.reserveAudit();
      await expect(owner.reserveAudit()).rejects.toThrow("LIMIT_OR_NOT_FOUND");
      await db.query('UPDATE "MemberEntitlement" SET "expiresAt"=now()-interval \'1 second\' WHERE "accountId"=$1',[a]);
      expect((await owner.overview()).plan).toBe("FREE");
      expect((await owner.overview()).boards).toHaveLength(4);
      await expect(owner.createBoard({title:"Over limit"})).rejects.toThrow("LIMIT_OR_NOT_FOUND");
      expect(await owner.exportOwnedNotes({boardId:fourth.id})).toEqual([{note:"My retained note"}]);
      await expect(outsider.exportOwnedNotes({boardId:fourth.id})).rejects.toThrow("LIMIT_OR_NOT_FOUND");
    } finally { await db.close(); }
  }, 30000);
});
