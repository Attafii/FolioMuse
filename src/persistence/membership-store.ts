import { randomUUID } from "node:crypto";
import type { Board, Entry, MembershipStore, Plan } from "@/domain/membership/contracts";

type Query = <T>(parts: TemplateStringsArray, ...params: unknown[]) => Promise<T[]>;
/** Create only behind a trusted, server-verified session adapter. No direct browser DB access. */
export function createMembershipStore(query: Query): MembershipStore {
  return {
    async resolveAccount({ issuer, subject }) {
      const [row] = await query<{ id: string }>`SELECT "id" FROM "MemberAccount" WHERE "issuer"=${issuer} AND "subject"=${subject}`;
      return row?.id ?? null;
    },
    async getPlan(accountId) {
      const [row] = await query<{ plan: Plan }>`SELECT member_plan(${accountId}::uuid) AS plan`;
      return row?.plan === "PRO" ? "PRO" : "FREE";
    },
    listBoards(accountId) {
      return query<Board>`SELECT "id", "title" FROM "MemberBoard" WHERE "accountId"=${accountId}::uuid ORDER BY "createdAt", "id"`;
    },
    async createBoard(accountId, title) {
      const id = randomUUID();
      const [row] = await query<{ accepted: boolean }>`SELECT member_create_board(${accountId}::uuid, ${id}::uuid, ${title}) AS accepted`;
      return row?.accepted ? { id, title } : null;
    },
    async putEntry(accountId, { boardId, itemId, note }) {
      const [row] = await query<{ accepted: boolean }>`SELECT member_put_entry(${accountId}::uuid, ${boardId}::uuid, ${itemId}, ${note}) AS accepted`;
      return row?.accepted === true;
    },
    async removeEntry(accountId, { boardId, itemId }) {
      const rows = await query<{ itemId: string }>`DELETE FROM "MemberBoardEntry" e USING "MemberBoard" b WHERE e."boardId"=b."id" AND b."id"=${boardId}::uuid AND b."accountId"=${accountId}::uuid AND e."itemId"=${itemId} RETURNING e."itemId"`;
      return rows.length === 1;
    },
    async deleteBoard(accountId, boardId) {
      const rows = await query<{ id: string }>`DELETE FROM "MemberBoard" WHERE "id"=${boardId}::uuid AND "accountId"=${accountId}::uuid RETURNING "id"`;
      return rows.length === 1;
    },
    async readOwnedEntries(accountId, boardId) {
      const rows = await query<{ itemId: string | null; note: string | null }>`SELECT e."itemId", e."note" FROM "MemberBoard" b LEFT JOIN "MemberBoardEntry" e ON e."boardId"=b."id" WHERE b."id"=${boardId}::uuid AND b."accountId"=${accountId}::uuid ORDER BY e."itemId"`;
      if (!rows.length) return null;
      return rows.flatMap((r): Entry[] => r.itemId !== null && r.note !== null ? [{ itemId: r.itemId, note:r.note }] : []);
    },
    async reserveAudit(accountId) {
      const [row] = await query<{ accepted: boolean }>`SELECT member_reserve_audit(${accountId}::uuid) AS accepted`;
      return row?.accepted === true;
    },
  };
}

/** Deliberately disabled until auth, migration and private API rollout are reviewed. */
export async function productionMembershipStore(): Promise<MembershipStore> {
  if (process.env.MEMBERSHIP_ENABLED !== "true" || !process.env.DATABASE_URL) throw new Error("Membership unavailable");
  const { prisma } = await import("@/lib/prisma");
  return createMembershipStore(<T>(parts: TemplateStringsArray, ...params: unknown[]) => prisma.$queryRaw<T[]>(parts, ...params));
}
