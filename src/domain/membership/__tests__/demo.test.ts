import { afterEach, describe, expect, it, vi } from "vitest";
import { demoAvailable,demoReset,demoService,demoSimulatePlan,hasDemo,startDemo } from "@/lib/membership-demo";

afterEach(()=>vi.unstubAllEnvs());
describe("local membership preview",()=>{
  it("fails closed outside explicit nonproduction mode",()=>{
    vi.stubEnv("NODE_ENV","production");vi.stubEnv("FOLIOMUSE_LOCAL_DEMO","true");
    expect(demoAvailable()).toBe(false);expect(()=>startDemo()).toThrow();
    vi.stubEnv("NODE_ENV","test");vi.stubEnv("FOLIOMUSE_LOCAL_DEMO","false");expect(()=>startDemo()).toThrow();
  });
  it("isolates users, validates tokens, saves and removes notes, preserves data on downgrade and revokes sessions",async()=>{
    vi.stubEnv("FOLIOMUSE_LOCAL_DEMO","true");
    const a=startDemo(), b=startDemo();
    try {
      const owner=demoService(a), stranger=demoService(b);
      const first=(await owner.overview()).boards[0];
      expect(await stranger.overview()).not.toEqual(await owner.overview());
      await expect(stranger.readOwnedEntries({boardId:first.id})).rejects.toThrow();
      await expect(stranger.deleteBoard({boardId:first.id})).rejects.toThrow();
      await expect(stranger.removeEntry({boardId:first.id,itemId:"sample-01"})).rejects.toThrow();
      await expect(demoService(a.slice(1)).overview()).rejects.toThrow();
      await owner.createBoard({title:"Second"});await owner.createBoard({title:"Third"});
      await expect(owner.createBoard({title:"Fourth"})).rejects.toThrow();
      demoSimulatePlan(a,"PRO");const extra=await owner.createBoard({title:"Fourth"});
      await owner.putEntry({boardId:extra.id,itemId:"sample-02",note:"Sample note"});
      await expect(owner.putEntry({boardId:extra.id,itemId:"not-a-fixture",note:"No"})).rejects.toThrow();
      demoSimulatePlan(a,"FREE");expect((await owner.overview()).boards).toHaveLength(4);
      expect(await owner.exportOwnedNotes({boardId:extra.id})).toEqual([{note:"Sample note"}]);
      await expect(stranger.exportOwnedNotes({boardId:extra.id})).rejects.toThrow();
      await owner.removeEntry({boardId:extra.id,itemId:"sample-02"});expect(await owner.readOwnedEntries({boardId:extra.id})).toEqual([]);
      await owner.deleteBoard({boardId:extra.id});expect((await owner.overview()).boards).toHaveLength(3);
      demoReset(a);expect(hasDemo(a)).toBe(false);await expect(owner.overview()).rejects.toThrow();expect(hasDemo(b)).toBe(true);
    }finally{demoReset(a);demoReset(b);}
  });
});
