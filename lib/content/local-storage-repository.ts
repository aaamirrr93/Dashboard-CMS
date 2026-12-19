import { ApiError } from "@/lib/api/client";
import type {
  ActivityLog,
  ApiClient,
  Entry,
  EntryStatus,
  Locale,
  MenuDefinition,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceSettings,
  WorkspaceSnapshot,
  WorkspaceUser,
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
import type {
  ApiClientTokenResult,
  ContentRepository,
  CreateApiClientInput,
  CreateEntryInput,
  CreateMenuInput,
  CreateTranslationInput,
  CreateUserInput,
  CreateWebhookInput,
  EntryAction,
  EntryActionOptions,
  LocaleInput,
  MediaRecord,
  MediaUpdateInput,
  MediaUploadInput,
  PublishingQueueKind,
  UpdateApiClientInput,
  UpdateEntryInput,
  UpdateMenuInput,
  UpdateUserInput,
  UpdateWebhookInput,
  WebhookCreateResult,
} from "./repository";
import { createId } from "./values";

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

  function requireEntry(snapshot: WorkspaceSnapshot, id: string): Entry {
    const entry = snapshot.entries.find((item) => item.id === id);
    if (!entry) {
      throw new ApiError({
        status: 404,
        code: "ENTRY_NOT_FOUND",
        message: "This entry no longer exists.",
      });
    }
    return entry;
  }

  function invalidTransition(from: EntryStatus, action: EntryAction): never {
    throw new ApiError({
      status: 409,
      code: "INVALID_STATUS_TRANSITION",
      message: `Cannot ${action.toLowerCase()} an entry that is ${from}.`,
    });
  }

  /** Applies one lifecycle action to a local entry, mirroring the backend rules. */
  function nextStatus(
    entry: Entry,
    action: EntryAction,
    options: EntryActionOptions,
    now: string,
  ): Partial<Entry> {
    const publishable = ["Draft", "In Review", "Scheduled"].includes(
      entry.status,
    );
    const republishable = publishable || entry.status === "Published";
    switch (action) {
      case "submit":
        if (entry.status !== "Draft") invalidTransition(entry.status, action);
        return { status: "In Review" };
      case "approve":
        if (entry.status !== "In Review") invalidTransition(entry.status, action);
        return {
          status: "Published",
          publishedAt: now,
          hasUnpublishedChanges: false,
        };
      case "reject":
        if (entry.status !== "In Review") invalidTransition(entry.status, action);
        return { status: "Draft" };
      case "publish":
        if (!republishable) invalidTransition(entry.status, action);
        return {
          status: "Published",
          publishedAt: now,
          scheduledAt: undefined,
          hasUnpublishedChanges: false,
        };
      case "unpublish":
        if (entry.status !== "Published") invalidTransition(entry.status, action);
        return { status: "Draft", hasUnpublishedChanges: true };
      case "archive":
        return { status: "Archived", scheduledAt: undefined };
      case "schedule": {
        if (!publishable) invalidTransition(entry.status, action);
        const scheduledAt = options.scheduledAt ?? "";
        const time = Date.parse(scheduledAt);
        if (!scheduledAt || Number.isNaN(time) || time <= Date.now()) {
          throw new ApiError({
            status: 422,
            code: "VALIDATION_FAILED",
            message: "Choose a publication time in the future.",
          });
        }
        return { status: "Scheduled", scheduledAt };
      }
      case "cancelSchedule":
        if (entry.status !== "Scheduled") invalidTransition(entry.status, action);
        return { status: "Draft", scheduledAt: undefined };
      default:
        return invalidTransition(entry.status, action);
    }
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

    async createSchema(schema: Schema): Promise<Schema> {
      const current = load();
      const now = new Date().toISOString();
      const saved: Schema = {
        ...schema,
        createdAt: schema.createdAt || now,
        updatedAt: now,
        version: schema.version || 1,
      };
      writeSnapshot({
        ...current,
        schemas: [...current.schemas.filter((item) => item.id !== saved.id), saved],
      });
      return saved;
    },

    async updateSchema(schema: Schema): Promise<Schema> {
      const current = load();
      const existing = current.schemas.find((item) => item.id === schema.id);
      if (!existing) return this.createSchema(schema);
      const saved: Schema = { ...existing, ...schema, updatedAt: new Date().toISOString() };
      writeSnapshot({
        ...current,
        schemas: current.schemas.map((item) =>
          item.id === saved.id ? saved : item,
        ),
      });
      return saved;
    },

    async saveSchemaFields(schema: Schema): Promise<Schema> {
      const current = load();
      const existing = current.schemas.find((item) => item.id === schema.id);
      if (!existing) return this.createSchema(schema);
      const saved: Schema = {
        ...existing,
        fields: schema.fields,
        titleField: schema.titleField,
        updatedAt: new Date().toISOString(),
      };
      writeSnapshot({
        ...current,
        schemas: current.schemas.map((item) =>
          item.id === saved.id ? saved : item,
        ),
      });
      return saved;
    },

    async deleteSchema(schema: Schema): Promise<void> {
      const current = load();
      writeSnapshot({
        ...current,
        schemas: current.schemas.filter(
          (item) => item.id !== schema.id && item.api !== schema.api,
        ),
      });
    },

    async listEntries(query): Promise<Entry[]> {
      const current = load();
      return query?.type
        ? current.entries.filter((entry) => entry.type === query.type)
        : current.entries;
    },

    async getEntry(id: string): Promise<Entry> {
      return requireEntry(load(), id);
    },

    async createEntry(input: CreateEntryInput): Promise<Entry> {
      const current = load();
      const now = new Date().toISOString();
      const schema = current.schemas.find((item) => item.id === input.type);
      const slugKey = schema?.fields.find((field) => field.type === "UID")?.key;
      const slug =
        input.slug ??
        (slugKey && typeof input.data[slugKey] === "string"
          ? (input.data[slugKey] as string)
          : undefined);
      const entry: Entry = {
        id: createId(),
        type: input.type,
        title: input.title ?? "Untitled",
        status: "Draft",
        authorId: input.authorId ?? current.config.users[0]?.id ?? "",
        locale: input.locale,
        createdAt: now,
        updatedAt: now,
        data: input.data,
        version: 1,
        translationGroupId: input.translationGroupId ?? createId(),
        slug,
        hasUnpublishedChanges: false,
      };
      writeSnapshot({ ...current, entries: [entry, ...current.entries] });
      return entry;
    },

    async updateEntry(id: string, input: UpdateEntryInput): Promise<Entry> {
      const current = load();
      const entry = requireEntry(current, id);
      if (input.version !== entry.version) {
        throw new ApiError({
          status: 409,
          code: "CONCURRENT_MODIFICATION",
          message:
            "This entry changed since you opened it. Reload it and try again.",
        });
      }
      const now = new Date().toISOString();
      const saved: Entry = {
        ...entry,
        data: input.data,
        title: input.title ?? entry.title,
        updatedAt: now,
        version: entry.version + 1,
        hasUnpublishedChanges:
          entry.status === "Published"
            ? true
            : entry.hasUnpublishedChanges,
      };
      writeSnapshot({
        ...current,
        entries: current.entries.map((item) => (item.id === id ? saved : item)),
      });
      return saved;
    },

    async deleteEntry(id: string): Promise<void> {
      const current = load();
      writeSnapshot({
        ...current,
        entries: current.entries.filter((entry) => entry.id !== id),
      });
    },

    async setEntryStatus(
      id: string,
      action: EntryAction,
      options: EntryActionOptions = {},
    ): Promise<Entry> {
      const current = load();
      const entry = requireEntry(current, id);
      const now = new Date().toISOString();
      const saved: Entry = {
        ...entry,
        ...nextStatus(entry, action, options, now),
        updatedAt: now,
        version: entry.version + 1,
      };
      writeSnapshot({
        ...current,
        entries: current.entries.map((item) => (item.id === id ? saved : item)),
      });
      return saved;
    },

    async listTranslations(id: string): Promise<Entry[]> {
      const current = load();
      const entry = requireEntry(current, id);
      return current.entries.filter(
        (item) => item.translationGroupId === entry.translationGroupId,
      );
    },

    async createTranslation(
      id: string,
      input: CreateTranslationInput,
    ): Promise<Entry> {
      const current = load();
      const parent = requireEntry(current, id);
      const exists = current.entries.some(
        (item) =>
          item.translationGroupId === parent.translationGroupId &&
          item.locale === input.locale,
      );
      if (exists) {
        throw new ApiError({
          status: 409,
          code: "CONFLICT",
          message: `A ${input.locale} version already exists in this translation group.`,
        });
      }
      const now = new Date().toISOString();
      const created: Entry = {
        id: createId(),
        type: parent.type,
        title: input.title ?? parent.title,
        status: "Draft",
        authorId: input.authorId ?? parent.authorId,
        locale: input.locale,
        createdAt: now,
        updatedAt: now,
        data: input.data,
        version: 1,
        translationGroupId: parent.translationGroupId,
        slug: input.slug,
        hasUnpublishedChanges: false,
      };
      writeSnapshot({
        ...current,
        entries: [created, ...current.entries],
      });
      return created;
    },

    async listPublishingQueue(kind: PublishingQueueKind): Promise<Entry[]> {
      const current = load();
      const status = kind === "review" ? "In Review" : "Scheduled";
      return current.entries
        .filter((entry) => entry.status === status)
        .sort((a, b) =>
          kind === "scheduled"
            ? (a.scheduledAt ?? a.updatedAt).localeCompare(
                b.scheduledAt ?? b.updatedAt,
              )
            : b.updatedAt.localeCompare(a.updatedAt),
        );
    },

    async listMedia(): Promise<MediaRecord[]> {
      return load().assets as MediaRecord[];
    },

    async uploadMedia(input: MediaUploadInput): Promise<MediaRecord> {
      const current = load();
      const now = new Date().toISOString();
      const isImage = input.file.type.startsWith("image/");
      const asset: MediaRecord = {
        id: createId(),
        name: input.file.name,
        type: isImage ? "Image" : "Document",
        sizeBytes: input.file.size,
        mimeType: input.file.type || "application/octet-stream",
        color: "#e9e6f4",
        art: isImage ? "shapes" : "pdf",
        alt: input.alt ?? "",
        caption: input.caption ?? null,
        description: input.description ?? null,
        visibility: input.visibility ?? "Private",
        createdAt: now,
        updatedAt: now,
        url:
          isImage && typeof URL !== "undefined" && URL.createObjectURL
            ? URL.createObjectURL(input.file)
            : undefined,
      };
      save("assets", [asset, ...current.assets]);
      return asset;
    },

    async updateMedia(
      id: string,
      input: MediaUpdateInput,
    ): Promise<MediaRecord> {
      const current = load();
      const existing = current.assets.find((asset) => asset.id === id);
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "MEDIA_NOT_FOUND",
          message: "This media asset no longer exists.",
        });
      }
      const updated: MediaRecord = {
        ...(existing as MediaRecord),
        ...(input.alt !== undefined ? { alt: input.alt ?? "" } : {}),
        ...(input.caption !== undefined ? { caption: input.caption } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.visibility !== undefined
          ? { visibility: input.visibility }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      save(
        "assets",
        current.assets.map((asset) => (asset.id === id ? updated : asset)),
      );
      return updated;
    },

    async deleteMedia(id: string): Promise<void> {
      const current = load();
      save(
        "assets",
        current.assets.filter((asset) => asset.id !== id),
      );
    },

    async createWebhook(input: CreateWebhookInput): Promise<WebhookCreateResult> {
      const current = load();
      const prefix = `whsec_${createId().replace(/-/g, "").slice(0, 8)}`;
      const webhook: Webhook = {
        id: createId(),
        name: input.name,
        url: input.url,
        events: input.events,
        enabled: input.enabled ?? true,
        secretPrefix: prefix,
        createdAt: new Date().toISOString(),
        deliveries: [],
      };
      save("webhooks", [webhook, ...current.webhooks]);
      return { webhook, secret: `${prefix}_local` };
    },

    async updateWebhook(
      id: string,
      input: UpdateWebhookInput,
    ): Promise<Webhook> {
      const current = load();
      const existing = current.webhooks.find((item) => item.id === id);
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "WEBHOOK_NOT_FOUND",
          message: "This webhook no longer exists.",
        });
      }
      const updated: Webhook = {
        ...existing,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.url !== undefined ? { url: input.url } : {}),
        ...(input.events !== undefined ? { events: input.events } : {}),
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      };
      save(
        "webhooks",
        current.webhooks.map((item) => (item.id === id ? updated : item)),
      );
      return updated;
    },

    async deleteWebhook(id: string): Promise<void> {
      const current = load();
      save(
        "webhooks",
        current.webhooks.filter((item) => item.id !== id),
      );
    },

    async testWebhook(): Promise<void> {
      // Local preview simulates deliveries in the view.
    },

    async redeliverWebhook(): Promise<void> {
      // Local preview simulates deliveries in the view.
    },

    async listWebhooks(): Promise<Webhook[]> {
      return load().webhooks;
    },

    async saveSettings(settings: WorkspaceSettings): Promise<WorkspaceSettings> {
      const current = load();
      const config: WorkspaceConfig = { ...current.config, settings };
      save("config", config);
      return settings;
    },

    async createLocale(input: LocaleInput): Promise<Locale> {
      const current = load();
      const locale: Locale = { ...input };
      save("config", {
        ...current.config,
        locales: [...current.config.locales, locale],
      });
      return locale;
    },

    async updateLocale(
      code: string,
      input: Partial<Omit<LocaleInput, "code">>,
    ): Promise<Locale> {
      const current = load();
      const existing = current.config.locales.find((item) => item.code === code);
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "LOCALE_NOT_FOUND",
          message: "This locale no longer exists.",
        });
      }
      const updated: Locale = { ...existing, ...input, code };
      save("config", {
        ...current.config,
        locales: current.config.locales.map((item) =>
          item.code === code ? updated : item,
        ),
      });
      return updated;
    },

    async deleteLocale(code: string): Promise<void> {
      const current = load();
      save("config", {
        ...current.config,
        locales: current.config.locales.filter((item) => item.code !== code),
      });
    },

    async listMenus(): Promise<MenuDefinition[]> {
      return load().config.menus;
    },

    async createMenu(input: CreateMenuInput): Promise<MenuDefinition> {
      const current = load();
      const base = input.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const uid = `menu-${base || "menu"}`;
      const taken = new Set(current.config.menus.map((menu) => menu.id));
      let id = uid;
      let suffix = 2;
      while (taken.has(id)) {
        id = `${uid}-${suffix}`;
        suffix += 1;
      }
      const menu: MenuDefinition = {
        id,
        uid: id,
        name: input.name,
        locale: input.locale,
        items: input.items,
        updatedAt: new Date().toISOString(),
        version: 1,
      };
      if (input.description) menu.description = input.description;
      save("config", {
        ...current.config,
        menus: [...current.config.menus, menu],
      });
      return menu;
    },

    async updateMenu(
      uid: string,
      input: UpdateMenuInput,
    ): Promise<MenuDefinition> {
      const current = load();
      const existing = current.config.menus.find(
        (menu) => menu.id === uid || menu.uid === uid,
      );
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "MENU_NOT_FOUND",
          message: "This menu no longer exists.",
        });
      }
      if (
        input.version !== undefined &&
        existing.version !== undefined &&
        input.version !== existing.version
      ) {
        throw new ApiError({
          status: 409,
          code: "CONCURRENT_MODIFICATION",
          message: "This menu changed since you opened it. Reload it and try again.",
        });
      }
      const saved: MenuDefinition = {
        ...existing,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        ...(input.items !== undefined ? { items: input.items } : {}),
        updatedAt: new Date().toISOString(),
        version: (existing.version ?? 1) + 1,
      };
      save("config", {
        ...current.config,
        menus: current.config.menus.map((menu) =>
          menu.id === existing.id ? saved : menu,
        ),
      });
      return saved;
    },

    async deleteMenu(uid: string): Promise<void> {
      const current = load();
      save("config", {
        ...current.config,
        menus: current.config.menus.filter(
          (menu) => menu.id !== uid && menu.uid !== uid,
        ),
      });
    },

    async listUsers(): Promise<WorkspaceUser[]> {
      return load().config.users;
    },

    async createUser(input: CreateUserInput): Promise<WorkspaceUser> {
      const current = load();
      const now = new Date().toISOString();
      const user: WorkspaceUser = {
        id: createId(),
        name: input.name,
        email: input.email,
        roleId: input.roleId,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      save("config", {
        ...current.config,
        users: [...current.config.users, user],
      });
      return user;
    },

    async updateUser(
      id: string,
      input: UpdateUserInput,
    ): Promise<WorkspaceUser> {
      const current = load();
      const existing = current.config.users.find((user) => user.id === id);
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "USER_NOT_FOUND",
          message: "This user no longer exists.",
        });
      }
      const updated: WorkspaceUser = {
        ...existing,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.roleId !== undefined ? { roleId: input.roleId } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        updatedAt: new Date().toISOString(),
      };
      save("config", {
        ...current.config,
        users: current.config.users.map((user) =>
          user.id === id ? updated : user,
        ),
      });
      return updated;
    },

    async listActivityLogs(): Promise<ActivityLog[]> {
      // Local mode builds its event list in the view from entries and toasts.
      return [];
    },

    async listApiClients(): Promise<ApiClient[]> {
      return load().apiClients;
    },

    async createApiClient(
      input: CreateApiClientInput,
    ): Promise<ApiClientTokenResult> {
      const current = load();
      const id = createId();
      const prefix = `fca_local_${id.replace(/-/g, "").slice(0, 8)}`;
      const client: ApiClient = {
        id,
        name: input.name,
        description: input.description ?? "",
        scopes: input.scopes,
        status: "Active",
        createdAt: new Date().toISOString(),
        expiresAt: input.expiresAt ?? null,
        lastUsedAt: null,
        tokenPrefix: prefix,
      };
      save("apiClients", [...current.apiClients, client]);
      return { client, token: `${prefix}_local_preview_secret` };
    },

    async updateApiClient(
      id: string,
      input: UpdateApiClientInput,
    ): Promise<ApiClient> {
      const current = load();
      const existing = current.apiClients.find((client) => client.id === id);
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "NOT_FOUND",
          message: "This API client no longer exists.",
        });
      }
      const updated: ApiClient = {
        ...existing,
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.scopes !== undefined ? { scopes: input.scopes } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
      };
      save(
        "apiClients",
        current.apiClients.map((client) =>
          client.id === id ? updated : client,
        ),
      );
      return updated;
    },

    async deleteApiClient(id: string): Promise<void> {
      const current = load();
      save(
        "apiClients",
        current.apiClients.map((client) =>
          client.id === id ? { ...client, status: "Revoked" } : client,
        ),
      );
    },

    async rotateApiClient(id: string): Promise<ApiClientTokenResult> {
      const current = load();
      const existing = current.apiClients.find((client) => client.id === id);
      if (!existing) {
        throw new ApiError({
          status: 404,
          code: "NOT_FOUND",
          message: "This API client no longer exists.",
        });
      }
      const prefix = `fca_local_${createId().replace(/-/g, "").slice(0, 8)}`;
      const updated: ApiClient = { ...existing, tokenPrefix: prefix };
      save(
        "apiClients",
        current.apiClients.map((client) =>
          client.id === id ? updated : client,
        ),
      );
      return { client: updated, token: `${prefix}_local_preview_secret` };
    },
  };
}
