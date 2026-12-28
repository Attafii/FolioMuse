import { isIP } from "node:net";
import type { RateLimiter, TurnstileVerifier } from "@/lib/anti-abuse";

const MAX_BODY_BYTES = 24_576;

export interface ProtectedPostContext {
  verifyToken: TurnstileVerifier;
  rateLimit: RateLimiter;
}

export function getClientIp(request: Request): string | null {
  // Vercel overwrites this header. On untrusted deployments do not allow a
  // caller-supplied forwarding header to choose their own production bucket.
  const header = process.env.VERCEL === "1" || process.env.NODE_ENV !== "production"
    ? request.headers.get("x-forwarded-for")
    : null;
  const ip = header?.trim();
  return ip && isIP(ip) ? ip.toLowerCase() : null;
}

export function getTurnstileToken(request: Request): string {
  return request.headers.get("x-turnstile-token") ?? "";
}

export async function enforceProtectedPost(
  request: Request,
  ctx: ProtectedPostContext,
): Promise<null | Response> {
  const token = getTurnstileToken(request);
  const ip = getClientIp(request);
  if (!token || token.length > 2048) {
    return Response.json({ error: "verification_failed" }, { status: 403 });
  }
  if (process.env.NODE_ENV === "production" && !ip) {
    return Response.json({ error: "submission_unavailable" }, {
      status: 503, headers: { "Retry-After": "60" },
    });
  }
  try {
    if (!await ctx.rateLimit.allow(ip ?? "unknown")) {
      return Response.json({ error: "rate_limited" }, {
        status: 429, headers: { "Retry-After": "86400" },
      });
    }
  } catch {
    return Response.json({ error: "submission_unavailable" }, {
      status: 503, headers: { "Retry-After": "60" },
    });
  }
  try {
    if (await ctx.verifyToken(token, ip)) return null;
    return Response.json({ error: "verification_failed" }, { status: 403 });
  } catch {
    return Response.json({ error: "submission_unavailable" }, {
      status: 503, headers: { "Retry-After": "60" },
    });
  }
}

export async function readSubmissionBody(
  request: Request,
): Promise<{ body: unknown } | { error: Response }> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return { error: Response.json({ error: "unsupported_media_type" }, { status: 415 }) };
  }
  const tooLarge = () => ({ error: Response.json({ error: "body_too_large" }, { status: 413 }) });
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
    return tooLarge();
  }
  const reader = request.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "", timedOut = false;
  const timeout = reader && setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 5000);
  try {
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY_BYTES) {
          void reader.cancel().catch(() => {});
          return tooLarge();
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    if (timedOut) return { error: Response.json({ error: "body_timeout" }, { status: 408 }) };
    return { body: JSON.parse(text + decoder.decode()) as unknown };
  } catch {
    return { error: Response.json({ error: "invalid_json" }, { status: 400 }) };
  } finally {
    if (timeout) clearTimeout(timeout);
    reader?.releaseLock();
  }
}
