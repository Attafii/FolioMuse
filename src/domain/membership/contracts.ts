import { z } from "zod";

export const limits = {
  FREE: { boards: 3, auditDaily: 1, entriesPerBoard: 50 },
  PRO: { boards: 30, auditDaily: 10, entriesPerBoard: 200 },
} as const;
export type Plan = keyof typeof limits;
export type Entitlement = { plan: Plan; expiresAt: Date | null };
export function effectivePlan(entitlement: Entitlement | null, now: Date): Plan {
  return entitlement?.plan === "PRO" && entitlement.expiresAt && entitlement.expiresAt > now ? "PRO" : "FREE";
}
export const boardInput = z.strictObject({ title: z.string().trim().min(1).max(120) });
export const entryInput = z.strictObject({ boardId: z.uuid(), itemId: z.string().trim().min(1).max(128), note: z.string().trim().max(2000) });
export const removeEntryInput = entryInput.omit({ note: true });
export const boardIdInput = z.strictObject({ boardId: z.uuid() });
export type Board = { id: string; title: string };
export type Entry = { itemId: string; note: string };
export type Identity = { issuer: string; subject: string };
export const identitySchema = z.strictObject({ issuer: z.string().min(1).max(300), subject: z.string().min(1).max(300) });
export interface MembershipStore {
  resolveAccount(identity: Identity): Promise<string | null>;
  getPlan(accountId: string): Promise<Plan>;
  listBoards(accountId: string): Promise<Board[]>;
  createBoard(accountId: string, title: string): Promise<Board | null>;
  putEntry(accountId: string, entry: z.infer<typeof entryInput>): Promise<boolean>;
  removeEntry(accountId: string, entry: z.infer<typeof removeEntryInput>): Promise<boolean>;
  deleteBoard(accountId: string, boardId: string): Promise<boolean>;
  readOwnedEntries(accountId: string, boardId: string): Promise<Entry[] | null>;
  reserveAudit(accountId: string): Promise<boolean>;
}
