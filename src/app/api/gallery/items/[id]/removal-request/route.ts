import { ProvenanceRepositoryPrisma } from "@/persistence/provenance-repository-prisma";
import { createCloudflareTurnstileVerifier, createSubmissionRateLimiter } from "@/lib/anti-abuse";
import { createRemovalPost } from "./handler";

const provenance = new ProvenanceRepositoryPrisma();

export const POST = createRemovalPost(
  (input) => provenance.filePublicRemovalRequest(input),
  createCloudflareTurnstileVerifier("removal-request"),
  createSubmissionRateLimiter(),
);
