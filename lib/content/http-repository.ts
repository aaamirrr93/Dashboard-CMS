import { apiRequest } from "@/lib/api/client";
import { listActivityLogs as apiListActivityLogs } from "@/lib/api/activity-logs";
import {
  createApiClient as apiCreateApiClient,
  listApiClients as apiListApiClients,
  revokeApiClient as apiRevokeApiClient,
  rotateApiClientToken as apiRotateApiClientToken,
  updateApiClient as apiUpdateApiClient,
} from "@/lib/api/api-clients";
import {
  createMenu as apiCreateMenu,
  deleteMenu as apiDeleteMenu,
  listMenus as apiListMenus,
  updateMenu as apiUpdateMenu,
} from "@/lib/api/menus";
import {
  createUser as apiCreateUser,
  listUsers as apiListUsers,
  updateUser as apiUpdateUser,
} from "@/lib/api/users";
import type {
  ActivityLog,
  ApiClient,
  ContentValues,
  Entry,
  EntryStatus,
  FieldDef,
  Locale,
  LocaleDirection,
  MediaKind,
  MenuDefinition,
  RoleId,
  Schema,
  Webhook,
  WebhookDelivery,
  WorkspaceConfig,
  WorkspaceSettings,
  WorkspaceSnapshot,
  WorkspaceUser,
} from "@/types/content";
import { WORKSPACE_VERSION, type WorkspaceSeed } from "./migrations";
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
import {
  toFieldsRequest,
  toSchemaPayload,
  toSchemaUpdatePayload,
} from "./schema-payload";

/**
 * HTTP implementation of `ContentRepository`.
 *
 * Reads use the backend envelopes through `lib/api/client`; writes send only
 * the properties each DTO accepts, because the backend rejects unknown JSON
 * properties. Schemas live in both the content-type and component endpoints;
 * `Schema.kind` decides which one a write goes to.
 */

type FieldDto = Partial<FieldDef>;
type SchemaDto = {
  id?: string;
  uid?: string;
  name?: string;
  api?: string;
  apiId?: string;
  kind?: Schema["kind"];
  icon?: string;
  description?: string;
  version?: number;
  titleField?: string | null;
  fields?: FieldDto[];
  createdAt?: string;
  updatedAt?: string;
  legacy?: Record<string, string>;
};

type EntryDto = {
  id: string;
  type: string;
  title?: string;
  status?: EntryStatus;
  authorId?: string;
  locale?: string;
  createdAt?: string;
  updatedAt?: string;
  data?: ContentValues;
  slug?: string | null;
  translationGroupId?: string;
  version?: number;
  publishedAt?: string | null;
  scheduledAt?: string | null;
  hasUnpublishedChanges?: boolean;
};

type PublishingEntryDto = Omit<EntryDto, "data">;

type MediaDto = {
  id: string;
  name?: string;
  originalFilename?: string;
  type?: MediaKind;
  sizeBytes?: number;
  mimeType?: string;
  alt?: string | null;
  caption?: string | null;
  description?: string | null;
  visibility?: "Public" | "Private";
  url?: string | null;
  width?: number | null;
  height?: number | null;
  createdAt?: string;
  updatedAt?: string;
};

type WebhookDeliveryDto = {
  id: string;
  event: string;
  statusCode?: number | null;
  succeeded?: boolean;
  attemptedAt?: string;
  error?: string | null;
  attempt?: number;
  nextRetryAt?: string | null;
  durationMs?: number | null;
};

type WebhookDto = {
  id: string;
  name: string;
  url: string;
  events?: string[];
  enabled?: boolean;
  secretPrefix?: string;
  createdAt?: string;
  deliveries?: WebhookDeliveryDto[];
  secret?: string | null;
};

type LocaleDto = {
  code: string;
  label: string;
  direction?: LocaleDirection;
  fallback?: string | null;
  enabled?: boolean;
};

type SettingsDto = {
  version?: number;
  workspaceName: string;
  cmsName: string;
  timezone: string;
  adminEmail: string;
  defaultLocale: string;
  fallbackLocale: string | null;
  maxUploadMb: number;
  pageSize: number;
  maxPageSize: number;
  previewUrlTemplate: string;
};

const PAGE_SIZE = 100;
const MAX_PAGES = 1000;

function toMedia(dto: MediaDto): MediaRecord {
  const type: MediaKind = dto.type ?? "Document";
  const record: MediaRecord = {
    id: dto.id,
    name: dto.name ?? dto.originalFilename ?? "Untitled",
    type,
    sizeBytes: dto.sizeBytes ?? 0,
    mimeType: dto.mimeType ?? "application/octet-stream",
    color: "#e9e6f4",
    art: type === "Document" ? "pdf" : "shapes",
    alt: dto.alt ?? "",
    createdAt: dto.createdAt ?? new Date().toISOString(),
    updatedAt: dto.updatedAt ?? new Date().toISOString(),
    caption: dto.caption ?? null,
    description: dto.description ?? null,
    visibility: dto.visibility ?? "Private",
    mediaType: type,
  };
  if (dto.url) record.url = dto.url;
  return record;
}

function toDelivery(dto: WebhookDeliveryDto): WebhookDelivery {
  const delivery: WebhookDelivery = {
    id: dto.id,
    event: dto.event,
    statusCode: dto.statusCode ?? null,
    succeeded: dto.succeeded ?? false,
    attemptedAt: dto.attemptedAt ?? new Date().toISOString(),
  };
  if (dto.error) delivery.error = dto.error;
  if (dto.attempt !== undefined) delivery.attempt = dto.attempt;
  if (dto.nextRetryAt !== undefined) delivery.nextRetryAt = dto.nextRetryAt;
  if (dto.durationMs !== undefined) delivery.durationMs = dto.durationMs;
  return delivery;
}

function toWebhook(dto: WebhookDto): Webhook {
  return {
    id: dto.id,
    name: dto.name,
    url: dto.url,
    events: dto.events ?? [],
    enabled: dto.enabled ?? true,
    secretPrefix: dto.secretPrefix ?? "whsec_",
    createdAt: dto.createdAt ?? new Date().toISOString(),
    deliveries: (dto.deliveries ?? []).map(toDelivery).slice(0, 50),
  };
}

function toLocale(dto: LocaleDto): Locale {
  return {
    code: dto.code,
    label: dto.label,
    direction: dto.direction === "rtl" ? "rtl" : "ltr",
    fallback: dto.fallback ?? null,
    enabled: dto.enabled ?? true,
  };
}

function toSettings(dto: SettingsDto): WorkspaceSettings {
  return {
    workspaceName: dto.workspaceName,
    cmsName: dto.cmsName,
    timezone: dto.timezone,
    adminEmail: dto.adminEmail,
    defaultLocale: dto.defaultLocale,
    fallbackLocale: dto.fallbackLocale ?? null,
    maxUploadMb: dto.maxUploadMb,
    pageSize: dto.pageSize,
    maxPageSize: dto.maxPageSize,
    previewUrlTemplate: dto.previewUrlTemplate,
  };
}

function baseUrlFor(schema: Schema): string {
  return schema.kind === "Component"
    ? "/admin/components"
    : "/admin/content-types";
}

/** Copies only the typed `FieldDef` properties the backend returns. */
function toField(dto: FieldDto): FieldDef {
  const field: FieldDef = {
    key: dto.key ?? "",
    name: dto.name ?? "",
    type: dto.type ?? "Text",
  };
  if (dto.required !== undefined) field.required = dto.required;
  if (dto.localized !== undefined) field.localized = dto.localized;
  if (dto.help) field.help = dto.help;
  if (dto.options) field.options = dto.options;
  if (dto.target) field.target = dto.target;
  if (dto.cardinality) field.cardinality = dto.cardinality;
  if (dto.min !== undefined && dto.min !== null) field.min = dto.min;
  if (dto.max !== undefined && dto.max !== null) field.max = dto.max;
  if (dto.minLength !== undefined) field.minLength = dto.minLength;
  if (dto.maxLength !== undefined) field.maxLength = dto.maxLength;
  if (dto.precision !== undefined) field.precision = dto.precision;
  if (dto.multiple !== undefined) field.multiple = dto.multiple;
  if (dto.component) field.component = dto.component;
  if (dto.components) field.components = dto.components;
  if (dto.mediaTypes) field.mediaTypes = dto.mediaTypes;
  if (dto.legacy) field.legacy = dto.legacy;
  return field;
}

function toSchema(dto: SchemaDto): Schema {
  return {
    id: dto.id ?? dto.uid ?? "",
    name: dto.name ?? "",
    api: dto.api ?? dto.apiId ?? "",
    kind: dto.kind ?? "Collection Type",
    icon: dto.icon ?? "file",
    description: dto.description ?? "",
    version: dto.version ?? 1,
    titleField: dto.titleField ?? undefined,
    fields: (dto.fields ?? []).map(toField),
    createdAt: dto.createdAt ?? new Date().toISOString(),
    updatedAt: dto.updatedAt ?? new Date().toISOString(),
    legacy: dto.legacy,
  };
}

function toEntry(dto: EntryDto): Entry {
  const entry: Entry = {
    id: dto.id,
    type: dto.type,
    title: dto.title ?? "",
    status: dto.status ?? "Draft",
    authorId: dto.authorId ?? "",
    locale: dto.locale ?? "en",
    createdAt: dto.createdAt ?? new Date().toISOString(),
    updatedAt: dto.updatedAt ?? new Date().toISOString(),
    data: dto.data ?? {},
    version: dto.version ?? 1,
    translationGroupId: dto.translationGroupId ?? dto.id,
    hasUnpublishedChanges: dto.hasUnpublishedChanges ?? false,
  };
  if (dto.slug) entry.slug = dto.slug;
  if (dto.publishedAt) entry.publishedAt = dto.publishedAt;
  if (dto.scheduledAt) entry.scheduledAt = dto.scheduledAt;
  return entry;
}

/** Reads every page of a collection (100 per request). */
async function readAllPages<T>(
  path: string,
  query: Record<string, string> = {},
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      ...query,
      page: String(page),
      size: String(PAGE_SIZE),
    });
    const data = await apiRequest<T[]>(`${path}?${params.toString()}`);
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return all;
}

const ACTION_PATHS: Record<EntryAction, string> = {
  submit: "submit",
  approve: "approve",
  reject: "reject",
  publish: "publish",
  unpublish: "unpublish",
  archive: "archive",
  schedule: "schedule",
  cancelSchedule: "schedule",
};

export function createHttpRepository(seed: WorkspaceSeed): ContentRepository {
  let settingsVersion: number | undefined;
  let lastLocales: Locale[] = seed.config.locales;
  let lastSettings: WorkspaceSettings = seed.config.settings;

  async function getEntry(id: string): Promise<Entry> {
    return toEntry(await apiRequest<EntryDto>(`/admin/entries/${id}`));
  }

  async function listEntries(query?: { type?: string }): Promise<Entry[]> {
    const rows = await readAllPages<EntryDto>(
      "/admin/entries",
      query?.type ? { type: query.type } : {},
    );
    return rows.map(toEntry);
  }

  async function createSchema(schema: Schema): Promise<Schema> {
    const dto = await apiRequest<SchemaDto>(baseUrlFor(schema), {
      method: "POST",
      body: toSchemaPayload(schema),
    });
    return toSchema(dto);
  }

  async function updateSchema(schema: Schema): Promise<Schema> {
    const dto = await apiRequest<SchemaDto>(
      `${baseUrlFor(schema)}/${schema.id}`,
      { method: "PUT", body: toSchemaUpdatePayload(schema) },
    );
    return toSchema(dto);
  }

  async function saveSchemaFields(schema: Schema): Promise<Schema> {
    const dto = await apiRequest<SchemaDto>(
      `${baseUrlFor(schema)}/${schema.id}/fields`,
      { method: "PUT", body: toFieldsRequest(schema) },
    );
    return toSchema(dto);
  }

  return {
    async loadWorkspace(): Promise<WorkspaceSnapshot> {
      const [contentTypes, components, entries] = await Promise.all([
        apiRequest<SchemaDto[]>("/admin/content-types"),
        apiRequest<SchemaDto[]>("/admin/components"),
        listEntries(),
      ]);
      // A role without these permissions still loads content; each resource
      // falls back to the seed value on its own.
      const [
        localeResult,
        settingsResult,
        webhookResult,
        mediaResult,
        menuResult,
        userResult,
        apiClientResult,
      ] = await Promise.allSettled([
        apiRequest<LocaleDto[]>("/admin/locales"),
        apiRequest<SettingsDto>("/admin/settings"),
        apiRequest<WebhookDto[]>("/admin/webhooks"),
        readAllPages<MediaDto>("/admin/media"),
        apiListMenus(),
        apiListUsers(),
        apiListApiClients(),
      ]);
      let locales = seed.config.locales;
      if (localeResult.status === "fulfilled") {
        locales = localeResult.value.map(toLocale);
      }
      let settings = seed.config.settings;
      if (settingsResult.status === "fulfilled") {
        settings = toSettings(settingsResult.value);
        settingsVersion = settingsResult.value.version;
      }
      const webhooks =
        webhookResult.status === "fulfilled"
          ? webhookResult.value.map(toWebhook)
          : seed.webhooks;
      const assets =
        mediaResult.status === "fulfilled"
          ? mediaResult.value.map(toMedia)
          : seed.assets;
      const menus =
        menuResult.status === "fulfilled"
          ? menuResult.value
          : seed.config.menus;
      const users =
        userResult.status === "fulfilled"
          ? userResult.value
          : seed.config.users;
      const apiClients =
        apiClientResult.status === "fulfilled"
          ? apiClientResult.value
          : seed.apiClients;
      lastLocales = locales;
      lastSettings = settings;
      return {
        version: WORKSPACE_VERSION,
        schemas: [...contentTypes, ...components].map(toSchema),
        entries,
        assets,
        apiClients,
        webhooks,
        config: { ...seed.config, locales, settings, menus, users },
        role: seed.config.roles[0]?.id ?? "",
        migrations: [],
      };
    },

    // Bulk writes stay for the modules that still store locally. The content
    // screens use the per-resource methods below.
    async saveSchemas(schemas: Schema[]): Promise<Schema[]> {
      // `loadWorkspace` is the source of truth; a full overwrite is not exposed.
      return schemas;
    },

    async saveEntries(entries: Entry[]): Promise<Entry[]> {
      return entries;
    },

    async saveApiClients(clients: ApiClient[]): Promise<ApiClient[]> {
      return clients;
    },

    async saveWebhooks(webhooks: Webhook[]): Promise<Webhook[]> {
      return webhooks;
    },

    async saveConfig(config: WorkspaceConfig): Promise<WorkspaceConfig> {
      // Locales: diff against the last known list so only changed rows are sent.
      let locales = lastLocales;
      let localesChanged = false;
      for (const next of config.locales) {
        const previous = lastLocales.find((item) => item.code === next.code);
        if (!previous) {
          const dto = await apiRequest<LocaleDto>("/admin/locales", {
            method: "POST",
            body: {
              code: next.code,
              label: next.label,
              direction: next.direction,
              fallback: next.fallback,
              enabled: next.enabled,
            },
          });
          locales = [...locales, toLocale(dto)];
          localesChanged = true;
        } else if (
          previous.label !== next.label ||
          previous.direction !== next.direction ||
          previous.fallback !== next.fallback ||
          previous.enabled !== next.enabled
        ) {
          const dto = await apiRequest<LocaleDto>(
            `/admin/locales/${encodeURIComponent(next.code)}`,
            {
              method: "PATCH",
              body: {
                label: next.label,
                direction: next.direction,
                fallback: next.fallback,
                enabled: next.enabled,
              },
            },
          );
          locales = locales.map((item) =>
            item.code === next.code ? toLocale(dto) : item,
          );
          localesChanged = true;
        }
      }
      for (const previous of lastLocales) {
        if (!config.locales.some((item) => item.code === previous.code)) {
          await apiRequest<void>(
            `/admin/locales/${encodeURIComponent(previous.code)}`,
            { method: "DELETE" },
          );
          locales = locales.filter((item) => item.code !== previous.code);
          localesChanged = true;
        }
      }
      lastLocales = locales;

      let settings = lastSettings;
      if (JSON.stringify(config.settings) !== JSON.stringify(lastSettings)) {
        const body: Record<string, unknown> = { ...config.settings };
        if (settingsVersion !== undefined) body.version = settingsVersion;
        const dto = await apiRequest<SettingsDto>("/admin/settings", {
          method: "PUT",
          body,
        });
        settings = toSettings(dto);
        settingsVersion = dto.version;
        lastSettings = settings;
      }
      return {
        ...config,
        locales: localesChanged ? locales : config.locales,
        settings,
      };
    },

    async saveRole(role: RoleId): Promise<RoleId> {
      return role;
    },

    createSchema,
    updateSchema,
    saveSchemaFields,

    async deleteSchema(schema: Schema): Promise<void> {
      await apiRequest<void>(`${baseUrlFor(schema)}/${schema.id}`, {
        method: "DELETE",
      });
    },

    listEntries,
    getEntry,

    async createEntry(input: CreateEntryInput): Promise<Entry> {
      const body: Record<string, unknown> = {
        type: input.type,
        locale: input.locale,
        data: input.data,
      };
      if (input.title) body.title = input.title;
      if (input.slug) body.slug = input.slug;
      if (input.translationGroupId) {
        body.translationGroupId = input.translationGroupId;
      }
      return toEntry(
        await apiRequest<EntryDto>("/admin/entries", { method: "POST", body }),
      );
    },

    async updateEntry(id: string, input: UpdateEntryInput): Promise<Entry> {
      const body: Record<string, unknown> = {
        version: input.version,
        data: input.data,
      };
      if (input.title) body.title = input.title;
      return toEntry(
        await apiRequest<EntryDto>(`/admin/entries/${id}`, {
          method: "PUT",
          body,
        }),
      );
    },

    async deleteEntry(id: string): Promise<void> {
      await apiRequest<void>(`/admin/entries/${id}`, { method: "DELETE" });
    },

    async setEntryStatus(
      id: string,
      action: EntryAction,
      options: EntryActionOptions = {},
    ): Promise<Entry> {
      const method = action === "cancelSchedule" ? "DELETE" : "POST";
      let body: unknown;
      if (action === "schedule") body = { scheduledAt: options.scheduledAt };
      if (action === "reject" && options.reason) body = { reason: options.reason };
      await apiRequest<unknown>(
        `/admin/publishing/entries/${id}/${ACTION_PATHS[action]}`,
        { method, body },
      );
      return getEntry(id);
    },

    async listTranslations(id: string): Promise<Entry[]> {
      const rows = await apiRequest<EntryDto[]>(
        `/admin/entries/${id}/translations`,
      );
      return rows.map(toEntry);
    },

    async createTranslation(
      id: string,
      input: CreateTranslationInput,
    ): Promise<Entry> {
      const body: Record<string, unknown> = {
        locale: input.locale,
        data: input.data,
      };
      if (input.title) body.title = input.title;
      if (input.slug) body.slug = input.slug;
      return toEntry(
        await apiRequest<EntryDto>(`/admin/entries/${id}/translations`, {
          method: "POST",
          body,
        }),
      );
    },

    async listPublishingQueue(kind: PublishingQueueKind): Promise<Entry[]> {
      const path =
        kind === "review"
          ? "/admin/publishing/review-queue"
          : "/admin/publishing/scheduled";
      const rows = await readAllPages<PublishingEntryDto>(path);
      return rows.map((row) => toEntry({ ...row, data: {} }));
    },

    async listMedia(): Promise<MediaRecord[]> {
      const rows = await readAllPages<MediaDto>("/admin/media");
      return rows.map(toMedia);
    },

    async uploadMedia(input: MediaUploadInput): Promise<MediaRecord> {
      const form = new FormData();
      form.append("file", input.file);
      if (input.alt) form.append("alt", input.alt);
      if (input.caption) form.append("caption", input.caption);
      if (input.description) form.append("description", input.description);
      if (input.visibility) form.append("visibility", input.visibility);
      const dto = await apiRequest<MediaDto>("/admin/media", {
        method: "POST",
        body: form,
      });
      return toMedia(dto);
    },

    async updateMedia(
      id: string,
      input: MediaUpdateInput,
    ): Promise<MediaRecord> {
      const body: Record<string, unknown> = {};
      if (input.alt !== undefined) body.alt = input.alt;
      if (input.caption !== undefined) body.caption = input.caption;
      if (input.description !== undefined) body.description = input.description;
      if (input.visibility !== undefined) body.visibility = input.visibility;
      const dto = await apiRequest<MediaDto>(`/admin/media/${id}`, {
        method: "PATCH",
        body,
      });
      return toMedia(dto);
    },

    async deleteMedia(id: string): Promise<void> {
      await apiRequest<void>(`/admin/media/${id}`, { method: "DELETE" });
    },

    async createWebhook(
      input: CreateWebhookInput,
    ): Promise<WebhookCreateResult> {
      const dto = await apiRequest<WebhookDto>("/admin/webhooks", {
        method: "POST",
        body: {
          name: input.name,
          url: input.url,
          events: input.events,
          enabled: input.enabled ?? true,
        },
      });
      const result: WebhookCreateResult = { webhook: toWebhook(dto) };
      if (dto.secret) result.secret = dto.secret;
      return result;
    },

    async updateWebhook(
      id: string,
      input: UpdateWebhookInput,
    ): Promise<Webhook> {
      const body: Record<string, unknown> = {};
      if (input.name !== undefined) body.name = input.name;
      if (input.url !== undefined) body.url = input.url;
      if (input.events !== undefined) body.events = input.events;
      if (input.enabled !== undefined) body.enabled = input.enabled;
      const dto = await apiRequest<WebhookDto>(`/admin/webhooks/${id}`, {
        method: "PATCH",
        body,
      });
      return toWebhook(dto);
    },

    async deleteWebhook(id: string): Promise<void> {
      await apiRequest<void>(`/admin/webhooks/${id}`, { method: "DELETE" });
    },

    async testWebhook(id: string): Promise<void> {
      await apiRequest<unknown>(`/admin/webhooks/${id}/test`, {
        method: "POST",
      });
    },

    async redeliverWebhook(deliveryId: string): Promise<void> {
      await apiRequest<unknown>(
        `/admin/webhooks/deliveries/${deliveryId}/redeliver`,
        { method: "POST" },
      );
    },

    async listWebhooks(): Promise<Webhook[]> {
      const rows = await apiRequest<WebhookDto[]>("/admin/webhooks");
      return rows.map(toWebhook);
    },

    async saveSettings(
      settings: WorkspaceSettings,
    ): Promise<WorkspaceSettings> {
      const body: Record<string, unknown> = { ...settings };
      if (settingsVersion !== undefined) body.version = settingsVersion;
      const dto = await apiRequest<SettingsDto>("/admin/settings", {
        method: "PUT",
        body,
      });
      const saved = toSettings(dto);
      settingsVersion = dto.version;
      lastSettings = saved;
      return saved;
    },

    async createLocale(input: LocaleInput): Promise<Locale> {
      const dto = await apiRequest<LocaleDto>("/admin/locales", {
        method: "POST",
        body: input,
      });
      const locale = toLocale(dto);
      lastLocales = [...lastLocales, locale];
      return locale;
    },

    async updateLocale(
      code: string,
      input: Partial<Omit<LocaleInput, "code">>,
    ): Promise<Locale> {
      const dto = await apiRequest<LocaleDto>(
        `/admin/locales/${encodeURIComponent(code)}`,
        { method: "PATCH", body: input },
      );
      const locale = toLocale(dto);
      lastLocales = lastLocales.map((item) =>
        item.code === code ? locale : item,
      );
      return locale;
    },

    async deleteLocale(code: string): Promise<void> {
      await apiRequest<void>(
        `/admin/locales/${encodeURIComponent(code)}`,
        { method: "DELETE" },
      );
      lastLocales = lastLocales.filter((item) => item.code !== code);
    },

    listMenus(): Promise<MenuDefinition[]> {
      return apiListMenus();
    },

    createMenu(input: CreateMenuInput): Promise<MenuDefinition> {
      return apiCreateMenu(input);
    },

    updateMenu(
      uid: string,
      input: UpdateMenuInput,
    ): Promise<MenuDefinition> {
      return apiUpdateMenu(uid, input);
    },

    deleteMenu(uid: string): Promise<void> {
      return apiDeleteMenu(uid);
    },

    listUsers(): Promise<WorkspaceUser[]> {
      return apiListUsers();
    },

    async createUser(input: CreateUserInput): Promise<WorkspaceUser> {
      const result = await apiCreateUser(input);
      return result.user;
    },

    updateUser(id: string, input: UpdateUserInput): Promise<WorkspaceUser> {
      return apiUpdateUser(id, input);
    },

    async listActivityLogs(): Promise<ActivityLog[]> {
      return apiListActivityLogs({ page: 1, size: 100, sort: "createdAt,desc" });
    },

    listApiClients(): Promise<ApiClient[]> {
      return apiListApiClients();
    },

    createApiClient(
      input: CreateApiClientInput,
    ): Promise<ApiClientTokenResult> {
      return apiCreateApiClient(input);
    },

    updateApiClient(
      id: string,
      input: UpdateApiClientInput,
    ): Promise<ApiClient> {
      return apiUpdateApiClient(id, input);
    },

    deleteApiClient(id: string): Promise<void> {
      return apiRevokeApiClient(id);
    },

    rotateApiClient(id: string): Promise<ApiClientTokenResult> {
      return apiRotateApiClientToken(id);
    },
  };
}
