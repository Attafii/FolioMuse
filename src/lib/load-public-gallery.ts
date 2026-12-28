import { GalleryRepositoryPrisma, AuditRepositoryPrisma } from "@/persistence/gallery-repository-prisma";
import { ProvenanceRepositoryPrisma } from "@/persistence/provenance-repository-prisma";
import { CurationServiceImpl } from "@/domain/curation/curation-service";
import type { GalleryQuery } from "@/lib/gallery-query";

const curation = new CurationServiceImpl(
  new GalleryRepositoryPrisma(),
  new AuditRepositoryPrisma(),
  new ProvenanceRepositoryPrisma(),
  { enqueueRebuild: async () => {} },
);

/** Server read path; the same service and eligibility predicate as public API. */
export async function loadPublicGalleryPage(query: GalleryQuery) {
  return curation.listAcceptedFiltered(query);
}
