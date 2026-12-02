import type {
  ApiClient,
  Entry,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceSnapshot,
} from "@/types/content";
import {
  CORRUPT_BACKUP_KEY,
  LEGACY_STORAGE_KEYS,
  PREVIOUS_STORAGE_KEYS,
  WORKSPACE_STORAGE_KEY,
  createSeedSnapshot,
  migrateLegacyWorkspace,
  restoreSnapshot,
  type LegacyWorkspace,
  type WorkspaceSeed,
} from "./migrations";
import type { ContentRepository } from "./repository";

/** The minimal slice of the Storage API the repository needs. */
export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/**
 * Creates the workspace repository.
 *
 * This is the only module in the codebase that reads or writes
 * `window.localStorage` for content. Everything else talks to
 * `ContentRepository`.
 */
export function createLocalStorageRepository(
  seed: WorkspaceSeed,
  providedStorage?: StorageLike,
): ContentRepository {
  function resolveStorage(): StorageLike {
    if (providedStorage) return providedStorage;
    if (typeof window === "undefined") {
      throw new Error(
        "The local content repository needs browser storage; load it from a client component.",
      );
    }
    return window.localStorage;
  }

  function readRaw(): string | null {
    try {
      return resolveStorage().getItem(WORKSPACE_STORAGE_KEY);
    } catch {
      throw new Error("Could not read content from browser storage.");
    }
  }

  /** Reads the previous snapshot key; it is migrated once into the current one. */
  function readPreviousRaw(): string | null {
    try {
      const storage = resolveStorage();
      for (const key of PREVIOUS_STORAGE_KEYS) {
        const raw = storage.getItem(key);
        if (raw !== null) return raw;
      }
      return null;
    } catch {
      return null;
    }
  }

  function writeSnapshot(snapshot: WorkspaceSnapshot): void {
    try {
      resolveStorage().setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify(snapshot),
      );
    } catch {
      throw new Error("Could not save content to browser storage.");
    }
  }

  function readLegacy(): LegacyWorkspace | null {
    const storage = resolveStorage();
    const read = (key: string): unknown => {
      try {
        const raw = storage.getItem(key);
        return raw === null ? undefined : (JSON.parse(raw) as unknown);
      } catch {
        return undefined;
      }
    };
    const schemas = read(LEGACY_STORAGE_KEYS.schemas);
    const entries = read(LEGACY_STORAGE_KEYS.entries);
    const role = read(LEGACY_STORAGE_KEYS.role);
    if (schemas === undefined && entries === undefined && role === undefined) {
      return null;
    }
    return { schemas, entries, role };
  }

  function recover(
    raw: string | null,
    note: string,
  ): WorkspaceSnapshot {
    if (raw !== null) {
      try {
        resolveStorage().setItem(CORRUPT_BACKUP_KEY, raw);
      } catch {
        // Backup is best effort; recovery still proceeds.
      }
    }
    const legacy = readLegacy();
    const snapshot = legacy
      ? migrateLegacyWorkspace(legacy, seed)
      : createSeedSnapshot(seed);
    snapshot.migrations = [
      ...snapshot.migrations,
      {
        version: snapshot.version,
        appliedAt: new Date().toISOString(),
        note,
      },
    ];
    writeSnapshot(snapshot);
    return snapshot;
  }

  function load(): WorkspaceSnapshot {
    const raw = readRaw();
    if (raw === null) {
      const previous = readPreviousRaw();
      if (previous !== null) {
        try {
          const parsed = JSON.parse(previous) as unknown;
          const { snapshot } = restoreSnapshot(parsed, seed);
          writeSnapshot(snapshot);
          return snapshot;
        } catch {
          return recover(
            previous,
            "Recovered unreadable previous workspace payload",
          );
        }
      }
      const legacy = readLegacy();
      if (legacy) {
        const migrated = migrateLegacyWorkspace(legacy, seed);
        writeSnapshot(migrated);
        return migrated;
      }
      const seeded = createSeedSnapshot(seed);
      writeSnapshot(seeded);
      return seeded;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return recover(raw, "Recovered unreadable forma-workspace-v4 payload");
    }

    try {
      const { snapshot, migrated } = restoreSnapshot(parsed, seed);
      if (migrated) writeSnapshot(snapshot);
      return snapshot;
    } catch {
      return recover(raw, "Recovered invalid forma-workspace-v4 payload");
    }
  }

  function save<K extends keyof WorkspaceSnapshot>(
    key: K,
    value: WorkspaceSnapshot[K],
  ): WorkspaceSnapshot[K] {
    const current = load();
    writeSnapshot({ ...current, [key]: value });
    return value;
  }

  return {
    async loadWorkspace(): Promise<WorkspaceSnapshot> {
      return load();
    },

    async saveSchemas(schemas: Schema[]): Promise<Schema[]> {
      return save("schemas", schemas);
    },

    async saveEntries(entries: Entry[]): Promise<Entry[]> {
      return save("entries", entries);
    },

    async saveApiClients(clients: ApiClient[]): Promise<ApiClient[]> {
      return save("apiClients", clients);
    },

    async saveWebhooks(webhooks: Webhook[]): Promise<Webhook[]> {
      return save("webhooks", webhooks);
    },

    async saveConfig(config: WorkspaceConfig): Promise<WorkspaceConfig> {
      return save("config", config);
    },

    async saveRole(role: RoleId): Promise<RoleId> {
      return save("role", role);
    },
  };
}
