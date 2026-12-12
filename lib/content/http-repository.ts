import { apiRequest } from "@/lib/api/client";
import type {
  ApiClient,
  ContentValues,
  Entry,
  EntryStatus,
  FieldDef,
  RoleId,
  Schema,
  Webhook,
  WorkspaceConfig,
  WorkspaceSnapshot,
} from "@/types/content";
import { WORKSPACE_VERSION, type WorkspaceSeed } from "./migrations";
import type {
  ContentRepository,
  CreateEntryInput,
  CreateTranslationInput,
  EntryAction,
  EntryActionOptions,
  PublishingQueueKind,
  UpdateEntryInput,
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

const PAGE_SIZE = 100;
const MAX_PAGES = 1000;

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
      return {
        version: WORKSPACE_VERSION,
        schemas: [...contentTypes, ...components].map(toSchema),
        entries,
        assets: seed.assets,
        apiClients: seed.apiClients,
        webhooks: seed.webhooks,
        config: seed.config,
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
      return config;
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
  };
}
