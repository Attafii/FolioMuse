import { randomBytes, randomUUID } from "node:crypto";
import { limits, type Board, type Entry, type Plan, type MembershipStore } from "@/domain/membership/contracts";
import { createMembershipService } from "@/lib/membership-service";

export const demoCookie = "foliomuse_demo_session";
const lifetime = 60 * 60 * 1000;
const fixtureItems = ["sample-01", "sample-02", "sample-03", "sample-04"];
export { fixtureItems };
type DemoAccount = { token: string; id: string; expires: number; plan: Plan; boards: Map<string, Board & { entries: Map<string, Entry> }>; audits: number };
const globalDemo = globalThis as typeof globalThis & { folioDemoSessions?: Map<string,DemoAccount> };
const sessions: Map<string,DemoAccount> = globalDemo.folioDemoSessions ??= new Map<string,DemoAccount>();
export function demoAvailable() { return process.env.NODE_ENV !== "production" && process.env.FOLIOMUSE_LOCAL_DEMO === "true"; }
function lookup(token: string | undefined) {
  if (!demoAvailable() || !token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const account = sessions.get(token);
  if (!account || account.expires <= Date.now()) { sessions.delete(token); return null; }
  return account;
}
export function startDemo() {
  if (!demoAvailable()) throw new Error("Demo unavailable");
  for (const [token, account] of sessions) if (account.expires <= Date.now()) sessions.delete(token);
  if (sessions.size >= 100) throw new Error("Demo capacity reached");
  const token = randomBytes(32).toString("hex"), id = randomUUID(), boardId = randomUUID();
  sessions.set(token, { token, id, expires: Date.now()+lifetime, plan:"FREE", boards:new Map([[boardId,{id:boardId,title:"My sample inspiration",entries:new Map([["sample-01",{itemId:"sample-01",note:"Compare project introductions."}]])}]]), audits:0 });
  return token;
}
export function demoReset(token:string|undefined) { if (lookup(token) && token) sessions.delete(token); }
/** Synthetic-only switch; never calls the production store, SDK or provider. */
export function demoSimulatePlan(token:string|undefined, plan:Plan) { const account=lookup(token); if (!account) throw new Error("Demo unavailable"); account.plan=plan; }
export function demoService(token:string|undefined) {
  const owned = (id:string) => { const a=lookup(token); if (!a || a.id!==id) throw new Error("Demo unavailable"); return a; };
  const store: MembershipStore = {
    async resolveAccount(identity) { const a=lookup(token); return a && identity.issuer==="local-demo" && identity.subject===a.id ? a.id : null; },
    async getPlan(id) { return owned(id).plan; },
    async listBoards(id) { return [...owned(id).boards.values()].map(({id,title})=>({id,title})); },
    async createBoard(id,title) { const a=owned(id); if(a.boards.size>=limits[a.plan].boards)return null; const board={id:randomUUID(),title}; a.boards.set(board.id,{...board,entries:new Map()});return board; },
    async putEntry(id, entry) { const a=owned(id), b=a.boards.get(entry.boardId); if(!b || !fixtureItems.includes(entry.itemId) || (!b.entries.has(entry.itemId)&& b.entries.size>=limits[a.plan].entriesPerBoard))return false;b.entries.set(entry.itemId,{itemId:entry.itemId,note:entry.note});return true; },
    async removeEntry(id,entry) { return owned(id).boards.get(entry.boardId)?.entries.delete(entry.itemId) ?? false; },
    async deleteBoard(id,boardId) { return owned(id).boards.delete(boardId); },
    async readOwnedEntries(id,boardId) { const b=owned(id).boards.get(boardId); return b ? [...b.entries.values()] : null; },
    async reserveAudit(id) { const a=owned(id); if(a.audits>=limits[a.plan].auditDaily)return false; a.audits++; return true; },
  };
  return createMembershipService(async()=>{const a=lookup(token);return a?{issuer:"local-demo",subject:a.id}:null;},store);
}
export function hasDemo(token:string|undefined){ return Boolean(lookup(token)); }
