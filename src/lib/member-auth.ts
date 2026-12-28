import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { memberAuthConfig,bindBetterAuthServer } from "@/lib/member-auth-contract";
import { createMembershipService } from "@/lib/membership-service";
import { createMembershipStore } from "@/persistence/membership-store";
import { buildPublicGalleryWhere } from "@/lib/gallery-query";
import { headers } from "next/headers";

const localHosts=["localhost","127.0.0.1","[::1]"];
export function memberRuntimeConfig(env=process.env) {
 const cfg=memberAuthConfig(env);if(!cfg||(env.NODE_ENV==="production"&&env.MEMBERSHIP_LOCAL_FIXTURE==="true"))return null;
 const fixture=env.NODE_ENV!=="production"&&env.MEMBERSHIP_LOCAL_FIXTURE==="true";
 if(fixture){try{const db=new URL(env.DATABASE_URL!);if(!localHosts.includes(db.hostname)||!localHosts.includes(new URL(cfg.baseURL).hostname)||!env.MEMBER_FIXTURE_MAILBOX_KEY||env.MEMBER_FIXTURE_MAILBOX_KEY.length<32)return null;}catch{return null;}}
 else if(env.NODE_ENV!=="production"||env.VERCEL!=="1"||env.MEMBER_PRIVACY_READY!=="true"||env.MEMBER_DATABASE_READY!=="true"||env.MEMBER_INGRESS_VERIFIED!=="true"||env.MEMBERSHIP_EMAIL_ENABLED!=="true"||!env.MEMBER_RESEND_API_KEY||!env.MEMBER_EMAIL_FROM||!env.MEMBER_AUTH_RATE_SECRET||env.MEMBER_AUTH_RATE_SECRET.length<32)return null;
 return {...cfg,fixture};
}
const globalAuth=globalThis as typeof globalThis & {folioMemberFixturePrisma?:PrismaClient;folioMemberVerificationLinks?:Map<string,{url:string;expires:number}>};
const links=globalAuth.folioMemberVerificationLinks??=new Map<string,{url:string;expires:number}>();
async function database(fixture:boolean){
 if(!fixture)return (await import("@/lib/prisma")).prisma;
  return globalAuth.folioMemberFixturePrisma??=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,ssl:false,max:2,connectionTimeoutMillis:5000})});
}
async function quota(db:PrismaClient,key:string,max:number){
 const rows=await db.$queryRaw<{used:number}[]>`INSERT INTO "MemberAuthQuota" ("key","day","used") VALUES (${key},(statement_timestamp() AT TIME ZONE 'UTC')::date,1) ON CONFLICT ("key","day") DO UPDATE SET "used"="MemberAuthQuota"."used"+1 WHERE "MemberAuthQuota"."used"<${max} RETURNING "used"`;
 return rows.length===1;
}
export async function authIngressAllowed(ip:string){
 const cfg=memberRuntimeConfig();if(!cfg)return false;
 const db=await database(cfg.fixture),secret=cfg.fixture?cfg.secret:process.env.MEMBER_AUTH_RATE_SECRET!;
 return quota(db,createHmac("sha256",secret).update(`auth-ip\0${ip}`).digest("hex"),100);
}
export function fixtureMailbox(email:string,key:string){
 const cfg=memberRuntimeConfig(),expected=process.env.MEMBER_FIXTURE_MAILBOX_KEY;
 if(!cfg?.fixture||!expected||Buffer.byteLength(key)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(key),Buffer.from(expected)))return null;
 const entry=links.get(email.toLowerCase());if(!entry||entry.expires<Date.now())return null;return entry.url;
}
async function sendMemberEmail(db:PrismaClient,cfg:NonNullable<ReturnType<typeof memberRuntimeConfig>>,email:string,url:string,kind:string){
 const secret=cfg.fixture?cfg.secret:process.env.MEMBER_AUTH_RATE_SECRET!;
 const digest=createHmac("sha256",secret).update(`auth-email\0${kind}\0${email.toLowerCase()}`).digest("hex");
 if(!await quota(db,digest,3)||!await quota(db,`auth-email-global-${kind}`,kind==="reset"?50:100))throw new Error("Email request unavailable; retry later");
 if(cfg.fixture){if(!email.endsWith(".invalid"))throw new Error("Only synthetic fixture addresses are accepted");links.set(email.toLowerCase(),{url,expires:Date.now()+15*60*1000});return;}
 const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${process.env.MEMBER_RESEND_API_KEY}`,"Content-Type":"application/json","Idempotency-Key":createHmac("sha256",secret).update(url).digest("hex")},body:JSON.stringify({from:process.env.MEMBER_EMAIL_FROM,to:[email],subject:kind==="reset"?"Reset your FolioMuse password":"Verify your FolioMuse account",text:`Open this link to ${kind==="reset"?"reset your password":"verify your email"}: ${url}`}),signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("Email delivery unavailable");
}
export async function getMemberAuth(){
 const cfg=memberRuntimeConfig();if(!cfg)throw new Error("Member auth unavailable");
 const db=await database(cfg.fixture);
 const auth=betterAuth({secret:cfg.secret,baseURL:cfg.baseURL,database:prismaAdapter(db,{provider:"postgresql"}),emailAndPassword:{enabled:true,requireEmailVerification:true,autoSignIn:false,minPasswordLength:12,maxPasswordLength:128,revokeSessionsOnPasswordReset:true,sendResetPassword:async({user,url})=>sendMemberEmail(db,cfg,user.email,url,"reset")},emailVerification:{sendOnSignUp:true,sendOnSignIn:true,autoSignInAfterVerification:false,expiresIn:900,sendVerificationEmail:async({user,url})=>sendMemberEmail(db,cfg,user.email,url,"verify")},session:{cookieCache:{enabled:false}},telemetry:{enabled:false},advanced:{ipAddress:{ipAddressHeaders:["x-forwarded-for"]}},trustedOrigins:[cfg.baseURL],plugins:[nextCookies()],rateLimit:{enabled:true,storage:"database",window:60,max:30,customRules:{"/sign-up/email":{window:60,max:5},"/sign-in/email":{window:60,max:10},"/send-verification-email":{window:60,max:3},"/request-password-reset":{window:60,max:3}}}});
 return {auth,db,cfg};
}
export async function getPrivateMemberContext(){
 if(!memberRuntimeConfig())return null;
 const {auth,db,cfg}=await getMemberAuth();
 const verified=bindBetterAuthServer(auth,async()=>new Headers(await headers()),cfg.issuer);
 const identity=await verified();if(!identity)return null;
 await db.$executeRaw`INSERT INTO "MemberAccount" ("id","issuer","subject") VALUES (${randomUUID()}::uuid,${identity.issuer},${identity.subject}) ON CONFLICT ("issuer","subject") DO NOTHING`;
 const store=createMembershipStore(<T>(parts:TemplateStringsArray,...params:unknown[])=>db.$queryRaw<T[]>(parts,...params));
 const putEntry=store.putEntry;
 store.putEntry=async(id,entry)=>{const existing=await store.readOwnedEntries(id,entry.boardId);if(!existing)return false;if(!existing.some(item=>item.itemId===entry.itemId)){if(cfg.fixture){if(!/^sample-0[1-4]$/.test(entry.itemId))return false;}else if(!await db.galleryItem.findFirst({where:{AND:[buildPublicGalleryWhere(),{id:entry.itemId}]},select:{id:true}}))return false;}return putEntry(id,entry);};
 const accountId=await store.resolveAccount(identity);if(!accountId)return null;
 return {accountId,subject:identity.subject,db,service:createMembershipService(async()=>identity,store)};
}




export async function getPrivateMemberService(){return (await getPrivateMemberContext())?.service??null;}
