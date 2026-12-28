import { boardInput, boardIdInput, entryInput, removeEntryInput, identitySchema, limits, type MembershipStore, type Identity } from "@/domain/membership/contracts";

/** Caller must bind a maintained SDK's verified server session, never request JSON or an unverified JWT. */
export type VerifiedSession = () => Promise<Identity | null>;
export class MembershipAccessError extends Error {
  constructor(public readonly code: "SIGN_IN_REQUIRED" | "ACCOUNT_UNAVAILABLE" | "LIMIT_OR_NOT_FOUND") { super(code); }
}
export function createMembershipService(verifiedSession: VerifiedSession, store: MembershipStore) {
  async function account() {
    const parsed = identitySchema.safeParse(await verifiedSession());
    if (!parsed.success) throw new MembershipAccessError("SIGN_IN_REQUIRED");
    const id = await store.resolveAccount(parsed.data);
    if (!id) throw new MembershipAccessError("ACCOUNT_UNAVAILABLE");
    return id;
  }
  return {
    async overview() {
      const id = await account();
      const plan = await store.getPlan(id);
      return { plan, limits: limits[plan], boards: await store.listBoards(id) };
    },
    async createBoard(input: unknown) {
      const id = await account();
      const result = await store.createBoard(id, boardInput.parse(input).title);
      if (!result) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
      return result;
    },
    async putEntry(input: unknown) {
      const id = await account();
      if (!await store.putEntry(id, entryInput.parse(input))) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
    },
    async removeEntry(input: unknown) {
      if (!await store.removeEntry(await account(), removeEntryInput.parse(input))) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
    },
    async deleteBoard(input: unknown) {
      if (!await store.deleteBoard(await account(), boardIdInput.parse(input).boardId)) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
    },
    async readOwnedEntries(input: unknown) {
      const id = await account();
      const entries = await store.readOwnedEntries(id, boardIdInput.parse(input).boardId);
      if (!entries) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
      return entries;
    },
    async exportOwnedNotes(input: unknown) {
      const id = await account();
      const entries = await store.readOwnedEntries(id, boardIdInput.parse(input).boardId);
      if (!entries) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
      // User-authored notes only; no gallery content/media or structure, even after downgrade.
      return entries.map(({ note }) => ({ note }));
    },
    async reserveAudit() {
      if (!await store.reserveAudit(await account())) throw new MembershipAccessError("LIMIT_OR_NOT_FOUND");
    },
  };
}
