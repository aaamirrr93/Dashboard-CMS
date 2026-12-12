import { isHttpBackend } from "@/lib/backend-mode";
import { createHttpRepository } from "./http-repository";
import { createLocalStorageRepository } from "./local-storage-repository";
import type { WorkspaceSeed } from "./migrations";
import type { ContentRepository } from "./repository";

export type { ContentRepository } from "./repository";
export type { WorkspaceSeed } from "./migrations";
export { createSeedSnapshot } from "./migrations";

let activeRepository: ContentRepository | null = null;

/**
 * Returns the process-wide repository. HTTP builds read and write the backend;
 * every other build keeps using browser storage. The seed is used for the
 * config that is still local, and as the fallback that fills an empty store.
 */
export function getContentRepository(seed: WorkspaceSeed): ContentRepository {
  if (!activeRepository) {
    activeRepository = isHttpBackend()
      ? createHttpRepository(seed)
      : createLocalStorageRepository(seed);
  }
  return activeRepository;
}
