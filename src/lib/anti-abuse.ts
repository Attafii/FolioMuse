import { createDurableSubmissionRateLimiter, reserveSubmissionQuota } from "@/lib/submission-quota";

// Anti-abuse contracts for public claim/removal submissions
// (plan portfolio-detail-page T4, ADR-0007 D5).
//
// - Turnstile siteverify is an injected async provider so routes can be
//   tested with fakes and the production binding is a thin Cloudflare call.
// - Rate limiting is a framework-agnostic sliding window per IP with an
//   optional daily cap. PRODUCTION MUST use a deployment-backed limiter
//   (e.g. edge/DB-backed), never a process-local-only limiter; this module
//   provides the contract and an in-memory fake for tests.
// - No tokens, IPs, or claimant data are ever logged.

export interface TurnstileVerifyResult {
  success: boolean;
}

export type TurnstileProvider = (token: string, remoteIp: string | null) => Promise<TurnstileVerifyResult>;

export type TurnstileVerifier = (token: string, remoteIp?: string | null) => Promise<boolean>;

/**
 * Create a Turnstile verifier. Fails closed: empty token or provider
 * exception => not verified (no provider call for empty token).
 */
export function createTurnstileVerifier(provider: TurnstileProvider): TurnstileVerifier {
  return async (token: string, remoteIp: string | null = null): Promise<boolean> => {
    if (!token) return false;
    try {
      const result = await provider(token, remoteIp);
      return result.success === true;
    } catch {
      return false;
    }
  };
}

/** Server-side Cloudflare verification scoped to the configured site and form. */
export function createCloudflareTurnstileVerifier(action: string): TurnstileVerifier {
  return async (token) => {
    const secret = process.env.TURNSTILE_SECRET_KEY;
    const hostname = process.env.TURNSTILE_EXPECTED_HOSTNAME?.trim().toLowerCase();
    if (!secret || !hostname) throw new Error("Verification unavailable");
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
    });
    if (!res.ok) throw new Error("Verification unavailable");
    const result: unknown = await res.json();
    if (!result || typeof result !== "object") return false;
    const data = result as Record<string, unknown>;
    if (Array.isArray(data["error-codes"]) &&
        data["error-codes"].some((code) => code === "internal-error" || code === "invalid-input-secret")) {
      throw new Error("Verification unavailable");
    }
    return data.success === true && data.action === action && data.hostname === hostname;
  };
}

/** Shared quotas: five attempts per ten minutes and twenty per rolling day. */
export function createSubmissionRateLimiter(): RateLimiter {
  if (process.env.NODE_ENV !== "production") return localSubmissionRateLimiter;
  if (process.env.RIGHTS_PRIVATE_INTAKE_READY !== "true") return { allow: async () => { throw new Error("Intake unavailable"); } };
  return createDurableSubmissionRateLimiter(
    process.env.RIGHTS_RATE_LIMIT_SECRET,
    reserveSubmissionQuota,
  );
}

const localSubmissionRateLimiter = createSlidingWindowRateLimiter({
  max: 5, windowMs: 600_000, dailyMax: 20,
});

export interface RateLimiterOptions {
  max: number; // submissions per window
  windowMs: number; // sliding window length
  dailyMax?: number; // optional daily cap
  now?: () => number; // injectable clock (ms epoch)
}

export interface RateLimiter {
  allow: (ip: string) => boolean | Promise<boolean>;
}

/**
 * In-memory sliding-window limiter (test/local fake). Production routes must
 * be composed with a deployment-backed limiter; do not ship this as the
 * production limiter (ADR-0007 D5: no process-local-only fallback).
 */
export function createSlidingWindowRateLimiter(options: RateLimiterOptions): RateLimiter {
  const now = options.now ?? (() => Date.now());
  const windowHits = new Map<string, number[]>();
  const dailyHits = new Map<string, number[]>();
  const DAY_MS = 86_400_000;

  function pruneWindow(ip: string, current: number): number[] {
    const hits = (windowHits.get(ip) ?? []).filter((t) => current - t < options.windowMs);
    return hits;
  }

  return {
    allow(ip: string): boolean {
      const current = now();

      // Daily cap check first.
      if (options.dailyMax !== undefined) {
        const daily = (dailyHits.get(ip) ?? []).filter((t) => current - t < DAY_MS);
        if (daily.length >= options.dailyMax) return false;
      }

      const hits = pruneWindow(ip, current);
      if (hits.length >= options.max) {
        windowHits.set(ip, hits);
        return false;
      }

      hits.push(current);
      windowHits.set(ip, hits);
      const daily = dailyHits.get(ip) ?? [];
      daily.push(current);
      dailyHits.set(ip, daily);
      return true;
    },
  };
}

/** RFC1918 + loopback detection used by route fakes and abuse guards. */
export function isPrivateIp(ip: string): boolean {
  const normalized = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized === "::1" || normalized === "127.0.0.1" || normalized === "0.0.0.0") return true;
  if (/^127\./.test(normalized)) return true;
  if (/^10\./.test(normalized)) return true;
  if (/^192\.168\./.test(normalized)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(normalized)) return true;
  return false;
}
