import { createLocalStorageRepository } from "./local-storage-repository";
import type { WorkspaceSeed } from "./migrations";
import type { ContentRepository } from "./repository";

export type { ContentRepository } from "./repository";
export type { WorkspaceSeed } from "./migrations";
export { createSeedSnapshot } from "./migrations";

let activeRepository: ContentRepository | null = null;

/**
 * Returns the process-wide repository. The seed is read once, when the
 * repository is created, and only used if storage is empty, unreadable, or
 * holds legacy payloads.
 */
export function getContentRepository(seed: WorkspaceSeed): ContentRepository {
  if (!activeRepository) {
    activeRepository = createLocalStorageRepository(seed);
  }
  return activeRepository;
}
