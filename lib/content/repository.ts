import type {
  ActivityLog,
  ApiClient,
  Asset,
  ContentValues,
  Entry,
  Locale,
  LocaleDirection,
  MediaKind,
  MenuDefinition,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceSettings,
  WorkspaceSnapshot,
  WorkspaceUser,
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

/** A media upload; `visibility` defaults to Private on the backend. */
export type MediaUploadInput = {
  file: File;
  alt?: string;
  caption?: string;
  description?: string;
  visibility?: "Public" | "Private";
};

/** Partial media metadata update; `null` or blank clears a text field. */
export type MediaUpdateInput = {
  alt?: string | null;
  caption?: string | null;
  description?: string | null;
  visibility?: "Public" | "Private";
};

/** A media item as returned by the backend, mapped to the frontend shape. */
export type MediaRecord = Asset & {
  caption?: string | null;
  description?: string | null;
  visibility?: "Public" | "Private";
  mediaType?: MediaKind;
};

export type CreateWebhookInput = {
  name: string;
  url: string;
  events: string[];
  enabled?: boolean;
};

export type UpdateWebhookInput = {
  name?: string;
  url?: string;
  events?: string[];
  enabled?: boolean;
};

export type WebhookCreateResult = {
  webhook: Webhook;
  /** Plaintext signing secret, returned once on create or rotate. */
  secret?: string;
};

export type LocaleInput = {
  code: string;
  label: string;
  direction: LocaleDirection;
  fallback: string | null;
  enabled: boolean;
};

export type CreateMenuInput = {
  name: string;
  description?: string;
  locale: string;
  items: MenuDefinition["items"];
};

export type UpdateMenuInput = {
  name?: string;
  description?: string;
  locale?: string;
  items?: MenuDefinition["items"];
  version?: number;
};

export type CreateUserInput = {
  name: string;
  email: string;
  /** Local preview ignores the password; HTTP mode sends it to the backend. */
  password?: string;
  roleId: string;
};

export type UpdateUserInput = {
  name?: string;
  email?: string;
  roleId?: string;
  active?: boolean;
};

export type CreateApiClientInput = {
  name: string;
  description?: string;
  scopes: string[];
  expiresAt?: string;
};

export type UpdateApiClientInput = {
  name?: string;
  description?: string;
  scopes?: string[];
  status?: "Active" | "Inactive";
  expiresAt?: string;
};

export type ApiClientTokenResult = {
  client: ApiClient;
  /** Plaintext bearer token, returned once on create or rotate. */
  token?: string;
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

  /** Media library in HTTP mode; local mode uses the seed assets. */
  listMedia(): Promise<MediaRecord[]>;
  uploadMedia(input: MediaUploadInput): Promise<MediaRecord>;
  updateMedia(id: string, input: MediaUpdateInput): Promise<MediaRecord>;
  deleteMedia(id: string): Promise<void>;

  /** Webhook endpoints and delivery actions. */
  createWebhook(input: CreateWebhookInput): Promise<WebhookCreateResult>;
  updateWebhook(id: string, input: UpdateWebhookInput): Promise<Webhook>;
  deleteWebhook(id: string): Promise<void>;
  testWebhook(id: string): Promise<void>;
  redeliverWebhook(deliveryId: string): Promise<void>;
  listWebhooks(): Promise<Webhook[]>;

  /** Workspace settings and locale administration. */
  saveSettings(settings: WorkspaceSettings): Promise<WorkspaceSettings>;
  createLocale(input: LocaleInput): Promise<Locale>;
  updateLocale(
    code: string,
    input: Partial<Omit<LocaleInput, "code">>,
  ): Promise<Locale>;
  deleteLocale(code: string): Promise<void>;

  /** Menus. */
  listMenus(): Promise<MenuDefinition[]>;
  createMenu(input: CreateMenuInput): Promise<MenuDefinition>;
  updateMenu(uid: string, input: UpdateMenuInput): Promise<MenuDefinition>;
  deleteMenu(uid: string): Promise<void>;

  /** Users. */
  listUsers(): Promise<WorkspaceUser[]>;
  createUser(input: CreateUserInput): Promise<WorkspaceUser>;
  updateUser(id: string, input: UpdateUserInput): Promise<WorkspaceUser>;

  /** Activity logs (read-only; local mode derives a list from entries). */
  listActivityLogs(): Promise<ActivityLog[]>;

  /** API clients and one-time bearer tokens. */
  listApiClients(): Promise<ApiClient[]>;
  createApiClient(input: CreateApiClientInput): Promise<ApiClientTokenResult>;
  updateApiClient(
    id: string,
    input: UpdateApiClientInput,
  ): Promise<ApiClient>;
  deleteApiClient(id: string): Promise<void>;
  rotateApiClient(id: string): Promise<ApiClientTokenResult>;
};
