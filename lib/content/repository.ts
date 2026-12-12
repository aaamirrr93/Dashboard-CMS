import type {
  ApiClient,
  ContentValues,
  Entry,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceSnapshot,
} from "@/types/content";

/** A new entry as accepted by `POST /admin/entries`. */
export type CreateEntryInput = {
  type: string;
  locale: string;
  data: ContentValues;
  title?: string;
  slug?: string;
  /** Joins an existing translation group; a new one is created when omitted. */
  translationGroupId?: string;
  /** Local backend only: the author to record. Never sent to the server. */
  authorId?: string;
};

/** A draft update as accepted by `PUT /admin/entries/{id}`. */
export type UpdateEntryInput = {
  /** The version the client read; a stale value becomes 409 CONCURRENT_MODIFICATION. */
  version: number;
  data: ContentValues;
  title?: string;
};

/** One locale version added to an existing translation group. */
export type CreateTranslationInput = {
  locale: string;
  data: ContentValues;
  title?: string;
  slug?: string;
  /** Local backend only. */
  authorId?: string;
};

/** Lifecycle actions, mapped onto `/admin/publishing/entries/{id}/*`. */
export const ENTRY_ACTIONS = [
  "submit",
  "approve",
  "reject",
  "publish",
  "unpublish",
  "archive",
  "schedule",
  "cancelSchedule",
] as const;

export type EntryAction = (typeof ENTRY_ACTIONS)[number];

export type EntryActionOptions = {
  /** Required by `schedule`; an ISO-8601 instant. */
  scheduledAt?: string;
  /** Optional rejection reason. */
  reason?: string;
};

/** Which publishing list to read. */
export type PublishingQueueKind = "review" | "scheduled";

/**
 * Backend-agnostic content persistence contract.
 *
 * Every method is asynchronous so the local-storage implementation and the
 * HTTP implementation are interchangeable. Views read through the store, which
 * uses this seam; nothing else touches storage or the network.
 */
export type ContentRepository = {
  loadWorkspace(): Promise<WorkspaceSnapshot>;
  saveSchemas(schemas: Schema[]): Promise<Schema[]>;
  saveEntries(entries: Entry[]): Promise<Entry[]>;
  saveApiClients(clients: ApiClient[]): Promise<ApiClient[]>;
  saveWebhooks(webhooks: Webhook[]): Promise<Webhook[]>;
  saveConfig(config: WorkspaceConfig): Promise<WorkspaceConfig>;
  saveRole(role: RoleId): Promise<RoleId>;

  /** Per-resource schema writes; components route to `/admin/components`. */
  createSchema(schema: Schema): Promise<Schema>;
  updateSchema(schema: Schema): Promise<Schema>;
  saveSchemaFields(schema: Schema): Promise<Schema>;
  deleteSchema(schema: Schema): Promise<void>;

  /** Reads every page of entries (100 per page in HTTP mode). */
  listEntries(query?: { type?: string }): Promise<Entry[]>;
  getEntry(id: string): Promise<Entry>;
  createEntry(input: CreateEntryInput): Promise<Entry>;
  updateEntry(id: string, input: UpdateEntryInput): Promise<Entry>;
  deleteEntry(id: string): Promise<void>;
  setEntryStatus(
    id: string,
    action: EntryAction,
    options?: EntryActionOptions,
  ): Promise<Entry>;

  listTranslations(id: string): Promise<Entry[]>;
  createTranslation(
    id: string,
    input: CreateTranslationInput,
  ): Promise<Entry>;

  listPublishingQueue(kind: PublishingQueueKind): Promise<Entry[]>;
};
