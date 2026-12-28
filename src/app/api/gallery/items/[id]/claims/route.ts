import { ProvenanceRepositoryPrisma } from "@/persistence/provenance-repository-prisma";
import { createCloudflareTurnstileVerifier, createSubmissionRateLimiter } from "@/lib/anti-abuse";
import { createClaimPost } from "./handler";

const provenance = new ProvenanceRepositoryPrisma();
export const POST = createClaimPost(
  (input) => provenance.filePublicOwnershipClaim(input),
  createCloudflareTurnstileVerifier("owner-claim"),
  createSubmissionRateLimiter(),
);
