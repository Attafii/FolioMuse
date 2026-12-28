import { z } from "zod";
import type { VerifiedSession } from "@/lib/membership-service";

const verifiedSessionSchema = z.object({
  user: z.object({ id: z.string().min(1).max(300), emailVerified: z.literal(true) }),
  session: z.object({ userId: z.string(), expiresAt: z.coerce.date() }),
});
/** Only trusted Better Auth server API results may reach this binder. Never pass a client-supplied session. */
export function bindVerifiedMemberSession(readSession:() => Promise<unknown>, issuer:string, now=()=>new Date()): VerifiedSession {
  return async()=>{
    const parsed=verifiedSessionSchema.safeParse(await readSession());
    if (!parsed.success || parsed.data.user.id!==parsed.data.session.userId || parsed.data.session.expiresAt<=now())return null;
    return { issuer, subject: parsed.data.user.id };
  };
}
export function memberAuthConfig(env:NodeJS.ProcessEnv) {
  if (env.MEMBERSHIP_ENABLED!=="true" || env.MEMBERSHIP_AUTH_ENABLED!=="true" || !env.DATABASE_URL) return null;
  const secret=env.BETTER_AUTH_SECRET, baseURL=env.BETTER_AUTH_URL;
  if(!secret || Buffer.byteLength(secret)<32 || !baseURL)return null;
  try {
    const url=new URL(baseURL);
    if(url.username || url.password || url.pathname!=="/" || url.search || url.hash)return null;
    if(url.protocol!=="https:" && !(env.NODE_ENV!=="production" && url.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname)))return null;
    return {secret,baseURL:url.origin,issuer:`better-auth:${url.origin}`};
  } catch { return null; }
}

/** Exact SDK getSession boundary; production caller must construct Better Auth with the reviewed config and database adapter. */
export interface BetterAuthServer {
  api: { getSession(input:{headers:Headers;query:{disableCookieCache:true}}):Promise<unknown> };
}
export function bindBetterAuthServer(auth:BetterAuthServer,requestHeaders:()=>Promise<Headers>,issuer:string):VerifiedSession {
  return bindVerifiedMemberSession(async()=>auth.api.getSession({headers:await requestHeaders(),query:{disableCookieCache:true}}),issuer);
}
