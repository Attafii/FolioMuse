import { describe,expect,it } from "vitest";
import { bindBetterAuthServer,bindVerifiedMemberSession,memberAuthConfig } from "@/lib/member-auth-contract";
const config:NodeJS.ProcessEnv={NODE_ENV:"production",MEMBERSHIP_ENABLED:"true",MEMBERSHIP_AUTH_ENABLED:"true",DATABASE_URL:"synthetic-only",BETTER_AUTH_SECRET:"x".repeat(64),BETTER_AUTH_URL:"https://example.invalid"};
describe("member auth boundary",()=>{
  it("requires explicit enablement, DB, secret and valid trusted origin",()=>{
    expect(memberAuthConfig(config)?.issuer).toBe("better-auth:https://example.invalid");
    for(const env of [{...config,MEMBERSHIP_AUTH_ENABLED:"false"},{...config,BETTER_AUTH_SECRET:"short"},{...config,BETTER_AUTH_URL:"http://example.invalid"},{...config,BETTER_AUTH_URL:"https://example.invalid/path"},{...config,DATABASE_URL:""}])expect(memberAuthConfig(env)).toBeNull();
  });
  it("rejects unverified, missing, expired and mismatched sessions",async()=>{
    const valid={user:{id:"verified-provider-id",emailVerified:true},session:{userId:"verified-provider-id",expiresAt:new Date(Date.now()+60000)}};
    const getter=bindBetterAuthServer({api:{async getSession(input){expect(input.query.disableCookieCache).toBe(true);return valid;}}},async()=>new Headers(),"trusted");
    expect(await getter()).toEqual({issuer:"trusted",subject:"verified-provider-id"});
    for(const invalid of [null,{...valid,user:{...valid.user,emailVerified:false}},{...valid,session:{...valid.session,expiresAt:new Date(0)}},{...valid,session:{...valid.session,userId:"different"}}])expect(await bindVerifiedMemberSession(async()=>invalid,"trusted")()).toBeNull();
  });
});
const fixture=process.env.FOLIOMUSE_BETTER_AUTH_FIXTURE_MODULE;
describe.skipIf(!fixture)("maintained Better Auth SDK synthetic sessions",()=>{
  it("accepts SDK-verified session and rejects missing, tampered and revoked cookies",async()=>{
    const {fixtures}=await import(/* @vite-ignore */ fixture!) as {fixtures:()=>Promise<{valid:unknown;missing:unknown;tampered:unknown;revoked:unknown}>};
    const results=await fixtures();
    expect(await bindVerifiedMemberSession(async()=>results.valid,"fixture")()).toMatchObject({issuer:"fixture",subject:expect.any(String)});
    for(const result of [results.missing,results.tampered,results.revoked])expect(await bindVerifiedMemberSession(async()=>result,"fixture")()).toBeNull();
  });
});
