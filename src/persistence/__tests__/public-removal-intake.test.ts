import { describe, expect, it, vi } from "vitest";
import { ProvenanceRepositoryPrisma } from "../provenance-repository-prisma";
const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: db.query } }));
describe("public creator evidence", () => {
  it("submits independent private receipts through fixed-state functions only", async () => {
    db.query.mockImplementation(async (_parts:TemplateStringsArray,id:string)=>[{id,status:"REQUESTED"}]);
    const repo=new ProvenanceRepositoryPrisma();
    const first=await repo.filePublicRemovalRequest({itemId:"fixture-item",requestedBy:"First requester",reason:"First reason"});
    const second=await repo.filePublicRemovalRequest({itemId:"fixture-item",requestedBy:"Second requester",reason:"Independent evidence"});
    expect(first.id).not.toBe(second.id);
    expect(first).toEqual({id:expect.any(String),status:"REQUESTED"});
    expect(second).toEqual({id:expect.any(String),status:"REQUESTED"});
    expect(db.query.mock.calls).toEqual([
      [expect.any(Array),first.id,"fixture-item","First requester","First reason"],
      [expect.any(Array),second.id,"fixture-item","Second requester","Independent evidence"],
    ]);
    expect(db.query.mock.calls[0][0].join("")).toContain("submit_creator_removal");
  });
});
