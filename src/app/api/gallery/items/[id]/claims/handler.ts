import { z } from "zod";
import type { RateLimiter, TurnstileVerifier } from "@/lib/anti-abuse";
import { enforceProtectedPost, readSubmissionBody } from "../_shared";

const inputSchema = z.object({
  itemId: z.string().min(1).max(200),
  claimantName: z.string().trim().min(1).max(200), claimantContact: z.string().trim().min(1).max(500),
}).strict();

export type ClaimSubmitter = (input: z.infer<typeof inputSchema>) => Promise<{ id: string; status: string }>;

export function createClaimPost(
  submit: ClaimSubmitter,
  verifyToken: TurnstileVerifier,
  rateLimit: RateLimiter,
) {
  return async function POST(
    request: Request,
    context: { params: Promise<{ id: string }> },
  ): Promise<Response> {
    const { id } = await context.params;
    const result = await readSubmissionBody(request);
    if ("error" in result) return result.error;
    const parsed = inputSchema.safeParse(result.body);
    if (!parsed.success) return Response.json({ error: "validation_failed" }, { status: 400 });
    if (parsed.data.itemId !== id) return Response.json({ error: "item_mismatch" }, { status: 400 });

    const blocked = await enforceProtectedPost(request, { verifyToken, rateLimit });
    if (blocked) return blocked;

    try {
      const record = await submit(parsed.data);
      // Private claimant details must never appear in the public response.
      return Response.json({ id: record.id, status: record.status }, { status: 202 });
    } catch {
      return Response.json({ error: "claim_unavailable" }, { status: 500 });
    }
  };
}
