import { afterEach, describe, expect, it, vi } from "vitest";
import { createCloudflareTurnstileVerifier } from "@/lib/anti-abuse";
import { createDurableSubmissionRateLimiter } from "@/lib/submission-quota";
import { createClaimPost } from "../claims/handler";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const input = { itemId: "demo", claimantName: "Owner", claimantContact: "owner@example.test" };
const context = { params: Promise.resolve({ id: "demo" }) };
function request(body: BodyInit, token = "mock-challenge") {
  return new Request("https://example.test", {
    method: "POST", body, headers: { "content-type": "application/json", "x-turnstile-token": token },
  });
}

describe("creator-rights anti-abuse", () => {
  it("uses the same durable pseudonym across instances, without writing the IP", async () => {
    const seen = new Set<string>();
    const reserve = vi.fn(async (key: string) => {
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const secret = "synthetic-only-test-secret-0123456789";
    await expect(createDurableSubmissionRateLimiter(secret, reserve).allow("203.0.113.17")).resolves.toBe(true);
    await expect(createDurableSubmissionRateLimiter(secret, reserve).allow("203.0.113.17")).resolves.toBe(false);
    expect(reserve.mock.calls[0][0]).toMatch(/^[0-9a-f]{64}$/);
    expect(reserve.mock.calls[0][0]).not.toContain("203.0.113");
    await expect(createDurableSubmissionRateLimiter(undefined, reserve).allow("203.0.113.17")).rejects.toThrow();
    expect(reserve).toHaveBeenCalledTimes(2);
  });

  it("returns 503 on quota outage and does not call verification or persistence", async () => {
    const submit = vi.fn();
    const verify = vi.fn();
    const post = createClaimPost(submit, verify, { allow: async () => { throw new Error("sensitive driver error"); } });
    const response = await post(request(JSON.stringify(input)), context);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "submission_unavailable" });
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(verify).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it("rejects oversized bodies with or without length and whitespace-only values before quota", async () => {
    const submit = vi.fn();
    const reserve = vi.fn(async () => true);
    const post = createClaimPost(submit, async () => true, { allow: reserve });
    for (const hasLength of [true, false]) {
      const oversized = request(JSON.stringify({ ...input, claimantName: "a".repeat(25000) }));
      if (hasLength) oversized.headers.set("content-length", "25000");
      expect((await post(oversized, context)).status).toBe(413);
    }
    expect((await post(request(JSON.stringify({ ...input, claimantName: "   " })), context)).status).toBe(400);
    expect(reserve).not.toHaveBeenCalled();
  });

  it("rejects overly long challenge tokens before reserving quota", async () => {
    const reserve = vi.fn(async () => true);
    const post = createClaimPost(vi.fn(), async () => true, { allow: reserve });
    expect((await post(request(JSON.stringify(input), "x".repeat(2049)), context)).status).toBe(403);
    expect(reserve).not.toHaveBeenCalled();
  });

  it("fails closed when a deployed request has no trusted single client IP", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    const reserve = vi.fn(async () => true);
    const post = createClaimPost(vi.fn(), async () => true, { allow: reserve });
    for (const value of ["", "invalid", "203.0.113.17, 203.0.113.18"]) {
      const candidate = request(JSON.stringify(input));
      if (value) candidate.headers.set("x-forwarded-for", value);
      expect((await post(candidate, context)).status).toBe(503);
    }
    expect(reserve).not.toHaveBeenCalled();
    const valid = request(JSON.stringify(input));
    valid.headers.set("x-forwarded-for", "203.0.113.17");
    const accepting = createClaimPost(async () => ({ id: "pending", status: "PENDING" }), async () => true, { allow: reserve });
    expect((await accepting(valid, context)).status).toBe(202);
    expect(reserve).toHaveBeenCalledWith("203.0.113.17");
  });

  it("times out an unfinished request stream before reserving quota", async () => {
    vi.useFakeTimers();
    const reserve = vi.fn(async () => true);
    const post = createClaimPost(vi.fn(), async () => true, { allow: reserve });
    const stalled = new Request("https://example.test", {
      method: "POST", body: new ReadableStream(),
      headers: { "content-type": "application/json", "x-turnstile-token": "mock" },
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    const response = post(stalled, context);
    await vi.advanceTimersByTimeAsync(5001);
    expect((await response).status).toBe(408);
    expect(reserve).not.toHaveBeenCalled();
  });

  it("requires a successful response matching exact action and hostname", async () => {
    vi.stubEnv("TURNSTILE_EXPECTED_HOSTNAME", "folio.example.test");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "synthetic-only");
    const response = { success: true, action: "owner-claim", hostname: "folio.example.test" };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(response))
      .mockResolvedValueOnce(Response.json({ ...response, action: "removal-request" }))
      .mockResolvedValueOnce(Response.json({ ...response, hostname: "other.example.test" }))
      .mockResolvedValueOnce(Response.json({ "error-codes": ["internal-error"] }))
      .mockResolvedValueOnce(new Response(null, { status: 502 }));
    vi.stubGlobal("fetch", fetch);
    const verify = createCloudflareTurnstileVerifier("owner-claim");
    await expect(verify("token")).resolves.toBe(true);
    await expect(verify("token")).resolves.toBe(false);
    await expect(verify("token")).resolves.toBe(false);
    await expect(verify("token")).rejects.toThrow();
    await expect(verify("token")).rejects.toThrow();
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
