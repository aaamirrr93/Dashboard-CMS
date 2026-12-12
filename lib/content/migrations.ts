import {
  ENTRY_STATUSES,
  SCHEMA_KINDS,
  type ApiClient,
  type Asset,
  type AssetRef,
  type BlockInstance,
  type ContentValues,
  type Entry,
  type EntryRef,
  type EntryStatus,
  type FieldDef,
  type MenuDefinition,
  type RoleId,
  type Schema,
  type SchemaKind,
  type Webhook,
  type WorkspaceConfig,
  type WorkspaceMigration,
  type WorkspaceRole,
  type WorkspaceSnapshot,
  type WorkspaceUser,
} from "@/types/content";
import {
  ROLE_PRESETS,
  isAdminRole,
  isPresetRoleId,
  normalizePermissions,
  permissionsFor,
  roleIdFromName,
  type PresetRoleId,
} from "@/lib/permissions";
import { deriveEntryTitle } from "./title";
import { RESERVED_SCHEMA_APIS } from "./schema-payload";
import {
  coerceLegacyValue,
  fieldKeyFromLabel,
  internalKeyFor,
  isFieldType,
  isInternalKey,
  isRecord,
  parseBlockArray,
  parseJsonValue,
  parseLegacyComponent,
  uniqueFieldKey,
} from "./values";

export const WORKSPACE_VERSION = 6;
export const WORKSPACE_STORAGE_KEY = "forma-workspace-v6";
/** Previous snapshot keys, read once and migrated into the current shape. */
export const PREVIOUS_STORAGE_KEYS = [
  "forma-workspace-v5",
  "forma-workspace-v4",
  "forma-workspace-v3",
  "forma-workspace-v2",
] as const;
export const CORRUPT_BACKUP_KEY = "forma-workspace-v6-corrupt";

export const LEGACY_STORAGE_KEYS = {
  schemas: "forma-schemas",
  entries: "forma-entries",
  role: "forma-role",
} as const;

export type WorkspaceSeed = {
  schemas: Schema[];
  entries: Entry[];
  assets: Asset[];
  apiClients: ApiClient[];
  webhooks: Webhook[];
  config: WorkspaceConfig;
};

export type LegacyWorkspace = {
  schemas?: unknown;
  entries?: unknown;
  role?: unknown;
};

type LegacyLike = Record<string, unknown>;

type LabelTarget = {
  id: string;
  type: string;
  title: string;
};

type SchemaLookup = {
  byId: Map<string, Schema>;
  byName: Map<string, string>;
  byApi: Map<string, string>;
};

const seedTimestamp = "2025-10-20T14:00:00.000Z";

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

const nowIso = () => new Date().toISOString();

function cloneData<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Backend rule for schema identifiers: lowercase, dashes, no dots. */
export const SCHEMA_ID_PATTERN = /^[a-z][a-z0-9-]{1,63}$/;

/** Turns any stored identifier into a value the backend accepts. */
export function backendApiId(raw: string): string {
  const base = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  const prefixed = /^[a-z]/.test(base) ? base : `type-${base}`.slice(0, 64);
  const value = prefixed.length >= 2 ? prefixed : "type";
  return (RESERVED_SCHEMA_APIS as readonly string[]).includes(value)
    ? `${value}-type`
    : value;
}

function slugId(raw: string): string {
  const value = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return value || "schema";
}

function uniqueId(base: string, taken: Set<string>): string {
  if (!taken.has(base)) {
    taken.add(base);
    return base;
  }
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  const id = `${base}-${suffix}`;
  taken.add(id);
  return id;
}

/** Parses the display strings used by earlier prototypes into ISO dates. */
function parseLegacyDate(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  const lower = value.toLowerCase();
  const now = Date.now();
  if (["just now", "moments ago", "today"].includes(lower)) {
    return new Date(now).toISOString();
  }
  if (lower === "yesterday") {
    return new Date(now - 24 * 60 * 60 * 1000).toISOString();
  }
  const relative = lower.match(
    /^(\d+)\s+(minute|hour|day)s?\s+ago$/,
  );
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2];
    const factor =
      unit === "minute" ? 60_000 : unit === "hour" ? 3_600_000 : 86_400_000;
    return new Date(now - amount * factor).toISOString();
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? undefined : new Date(parsed).toISOString();
}

function isoOr(raw: unknown, fallback: string): string {
  if (typeof raw === "string") {
    const parsed = parseLegacyDate(raw);
    if (parsed) return parsed;
  }
  return fallback;
}

function parseSizeBytes(raw: string): number {
  const match = raw.trim().match(/^([\d.]+)\s*(B|KB|MB|GB)$/i);
  if (!match) return 0;
  const value = Number(match[1]);
  const unit = match[2].toUpperCase();
  const factor =
    unit === "GB"
      ? 1024 ** 3
      : unit === "MB"
        ? 1024 ** 2
        : unit === "KB"
          ? 1024
          : 1;
  return Math.round(value * factor);
}

function guessMimeType(name: string, kind: string): string {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  const known: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    svg: "image/svg+xml",
    pdf: "application/pdf",
    mp4: "video/mp4",
    mp3: "audio/mpeg",
  };
  if (known[extension]) return known[extension];
  if (kind === "Document") return "application/pdf";
  if (kind === "Video") return "video/mp4";
  if (kind === "Audio") return "audio/mpeg";
  return "application/octet-stream";
}

function isSchemaKind(value: string): value is SchemaKind {
  return (SCHEMA_KINDS as readonly string[]).includes(value);
}

function isEntryStatus(value: string): value is EntryStatus {
  return (ENTRY_STATUSES as readonly string[]).includes(value);
}

function titleFieldFor(fields: FieldDef[]): string | undefined {
  const textLike = ["Text", "UID", "Email", "URL"];
  const preferred =
    fields.find((field) => field.required && textLike.includes(field.type)) ??
    fields.find((field) => textLike.includes(field.type)) ??
    fields[0];
  return preferred?.key;
}

/** Normalizes a pre-v2 field record so it can share the v2 migration path. */
function normalizeLegacyField(raw: unknown, index: number): LegacyLike {
  const record: LegacyLike = isRecord(raw) ? raw : {};
  const name = text(record.name) || `Field ${index + 1}`;
  const rawType = text(record.type, "Text");
  const known = isFieldType(rawType);
  const field: LegacyLike = {
    name,
    type: known ? rawType : "JSON",
  };
  if (record.required === true) field.required = true;
  if (record.localized === true) field.localized = true;
  if (typeof record.help === "string" && record.help) field.help = record.help;
  if (!known) field.legacy = { type: rawType };
  return field;
}

/** Normalizes a pre-v2 schema record into the v2 migration input shape. */
function normalizeLegacySchema(raw: unknown, index: number): LegacyLike {
  const record: LegacyLike = isRecord(raw) ? raw : {};
  const name = text(record.name) || `Content type ${index + 1}`;
  const rawKind = text(record.kind, "Collection Type");
  const fieldsSource = Array.isArray(record.fields) ? record.fields : [];
  const schema: LegacyLike = {
    name,
    api: text(record.api) || name.toLowerCase().replace(/\s+/g, "-"),
    kind: isSchemaKind(rawKind) ? rawKind : "Collection Type",
    icon: text(record.icon, "file"),
    description: text(record.description),
    fields: fieldsSource.map((field, position) =>
      normalizeLegacyField(field, position),
    ),
  };
  if (!isSchemaKind(rawKind)) schema.legacy = { kind: rawKind };
  return schema;
}

function resolveSchemaRef(
  lookup: SchemaLookup,
  value: string,
): string | undefined {
  if (!value) return undefined;
  if (lookup.byId.has(value)) return value;
  return lookup.byName.get(value) ?? lookup.byApi.get(value);
}

function presetIdFor(value: string): PresetRoleId | undefined {
  if (isPresetRoleId(value)) return value;
  const normalized = value.trim().toLowerCase();
  if (normalized === "super administrator" || normalized === "super admin") {
    return "super-admin";
  }
  if (normalized === "administrator" || normalized === "admin") {
    return "administrator";
  }
  if (normalized === "editor") return "editor";
  if (normalized === "author") return "author";
  return undefined;
}

type RoleMigration = {
  roles: WorkspaceRole[];
  /** Legacy role id/name to the stable id now used by `WorkspaceUser.roleId`. */
  idMap: Map<string, string>;
};

/**
 * Moves roles to stable ids and module/action permissions. Built-in names map
 * to their preset ids; custom roles keep their own slug id and stored
 * permissions. Every user reference is remapped through `idMap`.
 */
function migrateRoles(rawRoles: unknown[]): RoleMigration {
  const roles: WorkspaceRole[] = [];
  const idMap = new Map<string, string>();
  const taken = new Set<string>();

  rawRoles.filter(isRecord).forEach((raw, index) => {
    const oldId = text(raw.id) || text(raw.name) || `role-${index + 1}`;
    if (idMap.has(oldId)) return;

    const presetId = presetIdFor(oldId) ?? presetIdFor(text(raw.name));
    const preset = presetId ? ROLE_PRESETS[presetId] : undefined;
    const name = text(raw.name) || preset?.name || `Role ${index + 1}`;
    let id = presetId ?? roleIdFromName(name, taken);
    if (taken.has(id)) id = roleIdFromName(name, taken);
    taken.add(id);
    idMap.set(oldId, id);

    const stored = normalizePermissions(raw.permissions);
    roles.push({
      id,
      name,
      description: text(raw.description) || preset?.description,
      permissions:
        stored ??
        preset?.permissions ??
        permissionsFor({
          content: ["read", "create", "update"],
          media: ["read"],
          "activity-logs": ["read"],
        }),
    });
  });

  return { roles, idMap };
}

function migrateConfig(rawConfig: unknown, seed: WorkspaceConfig): WorkspaceConfig {
  if (!isRecord(rawConfig) || !Array.isArray(rawConfig.roles)) {
    return cloneData(seed);
  }
  const { roles, idMap } = migrateRoles(rawConfig.roles);
  if (!roles.length) return cloneData(seed);

  const locales = Array.isArray(rawConfig.locales)
    ? (rawConfig.locales as WorkspaceConfig["locales"])
    : cloneData(seed.locales);
  const menus = Array.isArray(rawConfig.menus)
    ? (rawConfig.menus as MenuDefinition[]).map((menu) => ({
        ...menu,
        updatedAt: menu.updatedAt ?? seedTimestamp,
      }))
    : cloneData(seed.menus);

  const users: WorkspaceUser[] = Array.isArray(rawConfig.users)
    ? rawConfig.users.filter(isRecord).map((user, index) => {
        const createdAt = isoOr(user.createdAt, seedTimestamp);
        const rawRoleId = text(user.roleId) || text(user.role);
        const mappedRoleId = idMap.get(rawRoleId) ?? rawRoleId;
        return {
          id: text(user.id) || `user-${index + 1}`,
          name: text(user.name) || `User ${index + 1}`,
          email: text(user.email),
          roleId: roles.some((role) => role.id === mappedRoleId)
            ? mappedRoleId
            : defaultRoleId(roles),
          active: user.active !== false,
          createdAt,
          updatedAt: isoOr(user.updatedAt, createdAt),
          lastLoginAt:
            typeof user.lastLoginAt === "string"
              ? isoOr(user.lastLoginAt, createdAt)
              : typeof user.lastLogin === "string"
                ? parseLegacyDate(user.lastLogin)
                : undefined,
        };
      })
    : cloneData(seed.users);

  const settings = isRecord(rawConfig.settings)
    ? { ...cloneData(seed.settings), ...(rawConfig.settings as object) }
    : cloneData(seed.settings);

  return {
    roles,
    locales,
    menus,
    users,
    settings,
  } as WorkspaceConfig;
}

function migrateAssets(rawAssets: unknown, seed: Asset[]): Asset[] {
  if (!Array.isArray(rawAssets)) return cloneData(seed);
  return rawAssets.filter(isRecord).map((asset, index) => {
    const name = text(asset.name) || `asset-${index + 1}`;
    const type = text(asset.type, "Image") as Asset["type"];
    const createdAt = isoOr(asset.createdAt, seedTimestamp);
    return {
      id: text(asset.id) || `asset-${index + 1}`,
      name,
      type,
      sizeBytes:
        typeof asset.sizeBytes === "number"
          ? asset.sizeBytes
          : parseSizeBytes(text(asset.size)),
      mimeType: text(asset.mimeType) || guessMimeType(name, type),
      color: text(asset.color, "#e9e6f4"),
      art: text(asset.art, "shapes"),
      alt: text(asset.alt),
      createdAt,
      updatedAt: isoOr(asset.updatedAt, createdAt),
      url: typeof asset.url === "string" ? asset.url : undefined,
    };
  });
}

function remapRelationValue(
  rawValue: unknown,
  field: FieldDef,
  lookup: SchemaLookup,
  entryIds: Map<string, string>,
): EntryRef | EntryRef[] | undefined {
  const mapOne = (raw: unknown): EntryRef | null => {
    if (!isRecord(raw)) return null;
    const rawId = raw.id;
    let id: string | null = null;
    if (typeof rawId === "string") id = entryIds.get(rawId) ?? rawId;
    else if (typeof rawId === "number") id = entryIds.get(String(rawId)) ?? null;
    return {
      id,
      label: text(raw.label),
      type: resolveSchemaRef(lookup, text(raw.type)) ?? field.target,
    };
  };

  if (field.cardinality === "many" && Array.isArray(rawValue)) {
    return rawValue
      .map(mapOne)
      .filter((ref): ref is EntryRef => ref !== null);
  }
  return mapOne(rawValue) ?? undefined;
}

function migrateEntryData(
  entryId: string,
  schema: Schema | undefined,
  rawData: unknown,
  options: {
    resolveAsset: (raw: string) => AssetRef | undefined;
    resolveRelation: (raw: string, field: FieldDef) => EntryRef;
    lookup: SchemaLookup;
    entryIds: Map<string, string>;
  },
): ContentValues {
  const source: LegacyLike = isRecord(rawData) ? rawData : {};
  const data: ContentValues = {};

  for (const [key, value] of Object.entries(source)) {
    if (isInternalKey(key)) data[key] = toContentValue(value);
  }

  const schemaFields = schema?.fields ?? [];
  const knownNames = new Set(schemaFields.map((field) => field.name));

  for (const field of schemaFields) {
    if (isInternalKey(field.key)) continue;
    const rawValue =
      source[field.name] !== undefined ? source[field.name] : source[field.key];
    if (rawValue === undefined || rawValue === null || rawValue === "") {
      continue;
    }

    if (field.type === "Dynamic Zone") {
      const blocks = parseBlockArray(rawValue, entryId);
      if (blocks) {
        data[field.key] = remapBlocks(blocks, options.lookup);
      } else {
        data[internalKeyFor(field.name)] = textValue(rawValue);
      }
      continue;
    }

    if (field.type === "Component") {
      const component =
        typeof rawValue === "string" ? parseLegacyComponent(rawValue) : rawValue;
      if (isRecord(component)) {
        data[field.key] = remapComponent(component, options.lookup);
      } else {
        data[internalKeyFor(field.name)] = textValue(rawValue);
      }
      continue;
    }

    if (field.type === "JSON") {
      const parsed =
        typeof rawValue === "string"
          ? parseJsonValue(rawValue)
          : toContentValue(rawValue);
      if (parsed === undefined) data[internalKeyFor(field.name)] = textValue(rawValue);
      else data[field.key] = parsed;
      continue;
    }

    if (
      field.type === "Relation" &&
      (isRecord(rawValue) || Array.isArray(rawValue))
    ) {
      const relation = remapRelationValue(
        rawValue,
        field,
        options.lookup,
        options.entryIds,
      );
      if (relation !== undefined) data[field.key] = relation;
      continue;
    }

    if (field.type === "Media" || field.type === "Multiple Media") {
      if (isRecord(rawValue) || Array.isArray(rawValue)) {
        data[field.key] = toContentValue(rawValue);
        continue;
      }
    }

    const coerced = coerceLegacyValue(field, textValue(rawValue), options);
    if (coerced === undefined) {
      data[internalKeyFor(field.name)] = textValue(rawValue);
    } else {
      data[field.key] = coerced;
    }
  }

  for (const [key, value] of Object.entries(source)) {
    if (isInternalKey(key) || knownNames.has(key)) continue;
    data[key] = toContentValue(value);
  }

  return data;
}

function remapComponent(
  value: LegacyLike,
  lookup: SchemaLookup,
): ContentValues {
  const componentId =
    resolveSchemaRef(lookup, text(value.component)) ?? text(value.component);
  const schema = lookup.byId.get(componentId);
  return {
    component: componentId,
    fields: remapFieldValues(
      isRecord(value.fields) ? value.fields : {},
      schema,
      lookup,
    ),
  } as ContentValues;
}

function remapBlocks(
  blocks: BlockInstance[],
  lookup: SchemaLookup,
): BlockInstance[] {
  return blocks.map((block) => {
    const componentId =
      resolveSchemaRef(lookup, block.component) ?? block.component;
    return {
      id: block.id,
      component: componentId,
      fields: remapFieldValues(
        block.fields,
        lookup.byId.get(componentId),
        lookup,
      ),
    };
  });
}

/** Renames component field labels to stable keys without touching values. */
function remapFieldValues(
  rawFields: LegacyLike,
  schema: Schema | undefined,
  lookup: SchemaLookup,
): ContentValues {
  const data: ContentValues = {};
  for (const [key, value] of Object.entries(rawFields)) {
    if (isInternalKey(key)) {
      data[key] = toContentValue(value);
      continue;
    }
    const field =
      schema?.fields.find((item) => item.name === key) ??
      schema?.fields.find((item) => item.key === key);
    const nextKey = field?.key ?? key;
    if (field?.type === "Component" && isRecord(value)) {
      data[nextKey] = remapComponent(value, lookup);
    } else if (field?.type === "Dynamic Zone" && Array.isArray(value)) {
      data[nextKey] = remapBlocks(value as BlockInstance[], lookup);
    } else {
      data[nextKey] = toContentValue(value);
    }
  }
  return data;
}

function textValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  return String(value);
}

function toContentValue(value: unknown): ContentValues[string] {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return value;
  }
  if (Array.isArray(value)) return value as unknown as ContentValues[string];
  if (isRecord(value)) return value as ContentValues;
  return String(value);
}

function buildAssetIndex(assets: Asset[]): Map<string, AssetRef> {
  const index = new Map<string, AssetRef>();
  for (const asset of assets) {
    index.set(asset.name.toLowerCase(), { id: asset.id, alt: asset.alt });
  }
  return index;
}

function buildLabelIndex(targets: LabelTarget[]) {
  const index = new Map<string, LabelTarget[]>();
  for (const target of targets) {
    const key = target.title.trim().toLowerCase();
    if (!key) continue;
    const bucket = index.get(key);
    if (bucket) bucket.push(target);
    else index.set(key, [target]);
  }

  return (label: string, field: FieldDef): EntryRef => {
    const key = label.trim().toLowerCase();
    const candidates = index.get(key) ?? [];
    const scoped = field.target
      ? candidates.filter((candidate) => candidate.type === field.target)
      : [];
    const match = scoped.length === 1 ? scoped[0] : null;
    if (match) {
      return { id: match.id, label: match.title, type: match.type };
    }
    return { id: null, label, type: field.target };
  };
}

function resolveAuthor(name: string, users: WorkspaceUser[]): string {
  const match = users.find(
    (user) => user.name.toLowerCase() === name.trim().toLowerCase(),
  );
  if (match) return match.id;
  return (
    users.find((user) => user.roleId === "administrator")?.id ??
    users[0]?.id ??
    ""
  );
}

/**
 * Adds the version 6 entry metadata to entries stored by earlier snapshots.
 * The concurrency counter starts at 1, translations are grouped by their slug
 * (one group per type + slug), the slug is copied from the first UID field, and
 * the published/scheduled timestamps are recovered where the status implies
 * them. Existing values are never overwritten.
 */
export function withEntryMetadata(
  entries: Entry[],
  schemas: Schema[],
): Entry[] {
  const slugKeyFor = (type: string) => {
    const schema = schemas.find((item) => item.id === type);
    return schema?.fields.find((field) => field.type === "UID")?.key;
  };
  const dateKeyFor = (type: string) => {
    const schema = schemas.find((item) => item.id === type);
    return schema?.fields.find((field) => field.type === "DateTime")?.key;
  };

  const slugs = entries.map((entry) => {
    if (entry.slug) return entry.slug;
    const key = slugKeyFor(entry.type);
    const value = key ? entry.data[key] : undefined;
    return typeof value === "string" && value ? value : undefined;
  });

  const groups = new Map<string, string>();
  entries.forEach((entry, index) => {
    const slug = slugs[index];
    if (!slug) return;
    const key = `${entry.type}:${slug}`;
    const current = groups.get(key);
    if (!current || entry.id < current) groups.set(key, entry.id);
  });

  return entries.map((entry, index) => {
    const slug = slugs[index];
    const scheduledKey = dateKeyFor(entry.type);
    const scheduledValue = scheduledKey ? entry.data[scheduledKey] : undefined;
    const next: Entry = {
      ...entry,
      version:
        typeof entry.version === "number" && entry.version > 0
          ? entry.version
          : 1,
      translationGroupId:
        entry.translationGroupId ||
        (slug ? groups.get(`${entry.type}:${slug}`) : undefined) ||
        entry.id,
      hasUnpublishedChanges: entry.hasUnpublishedChanges ?? false,
    };
    if (!next.slug && slug) next.slug = slug;
    if (!next.publishedAt && entry.status === "Published") {
      next.publishedAt = entry.updatedAt;
    }
    if (
      !next.scheduledAt &&
      entry.status === "Scheduled" &&
      typeof scheduledValue === "string" &&
      scheduledValue
    ) {
      next.scheduledAt = scheduledValue;
    }
    return next;
  });
}

/** Preferred first-render role: a role that can manage roles, else the first. */
export function defaultRoleId(roles: WorkspaceConfig["roles"]): RoleId {
  return (
    roles.find((role) => role.id === "administrator")?.id ??
    roles.find((role) => isAdminRole(role))?.id ??
    roles[0]?.id ??
    "administrator"
  );
}

export function createSeedSnapshot(seed: WorkspaceSeed): WorkspaceSnapshot {
  return {
    version: WORKSPACE_VERSION,
    schemas: cloneData(seed.schemas),
    entries: withEntryMetadata(cloneData(seed.entries), seed.schemas),
    assets: cloneData(seed.assets),
    apiClients: cloneData(seed.apiClients),
    webhooks: cloneData(seed.webhooks),
    config: cloneData(seed.config),
    role: defaultRoleId(seed.config.roles),
    migrations: [],
  };
}

type MigrationInput = {
  version?: unknown;
  schemas?: unknown;
  entries?: unknown;
  assets?: unknown;
  apiClients?: unknown;
  webhooks?: unknown;
  config?: unknown;
  role?: unknown;
  migrations?: unknown;
};

/**
 * Migrates a version 2 payload (display-name keys, numeric entry ids, display
 * timestamps) into the stable-key/stable-id version 3 shape. Values are
 * renamed, never dropped: anything that cannot be mapped is preserved under
 * its original key.
 */
function migrateV2Workspace(
  raw: MigrationInput,
  seed: WorkspaceSeed,
  note: string,
): WorkspaceSnapshot {
  const rawSchemas = Array.isArray(raw.schemas) ? raw.schemas : [];
  const usedSchemaIds = new Set<string>();
  const byName = new Map<string, string>();
  const byApi = new Map<string, string>();

  const schemas: Schema[] = rawSchemas.map((item, index) => {
    const record: LegacyLike = isRecord(item) ? item : {};
    const name = text(record.name) || `Content type ${index + 1}`;
    const api = text(record.api) || name.toLowerCase().replace(/\s+/g, "-");
    const id = uniqueId(slugId(api || name), usedSchemaIds);
    const rawKind = text(record.kind, "Collection Type");
    const kind = isSchemaKind(rawKind) ? rawKind : "Collection Type";

    const rawFields = Array.isArray(record.fields) ? record.fields : [];
    const fields: FieldDef[] = [];
    for (const [position, rawField] of rawFields.entries()) {
      const field: LegacyLike = isRecord(rawField) ? rawField : {};
      const label = text(field.name) || `Field ${position + 1}`;
      const existingKey = text(field.key);
      const key =
        existingKey && !fields.some((item) => item.key === existingKey)
          ? existingKey
          : uniqueFieldKey(fields, existingKey || label);
      const rawType = text(field.type, "Text");
      const known = isFieldType(rawType);
      const next: FieldDef = {
        key: fieldKeyFromLabel(key),
        name: label,
        type: known ? rawType : "JSON",
      };
      if (field.required === true) next.required = true;
      if (field.localized === true) next.localized = true;
      if (typeof field.help === "string" && field.help) next.help = field.help;
      if (Array.isArray(field.options)) {
        next.options = field.options.filter(
          (option): option is string => typeof option === "string",
        );
      }
      if (typeof field.target === "string" && field.target) {
        next.target = field.target;
      }
      if (field.cardinality === "one" || field.cardinality === "many") {
        next.cardinality = field.cardinality;
      }
      for (const numeric of ["min", "max", "minLength", "maxLength", "precision"] as const) {
        if (typeof field[numeric] === "number") next[numeric] = field[numeric];
      }
      if (field.multiple === true) next.multiple = true;
      if (typeof field.component === "string" && field.component) {
        next.component = field.component;
      }
      if (Array.isArray(field.components)) {
        next.components = field.components.filter(
          (component): component is string => typeof component === "string",
        );
      }
      if (Array.isArray(field.mediaTypes)) {
        next.mediaTypes = field.mediaTypes as FieldDef["mediaTypes"];
      }
      if (isRecord(field.legacy)) next.legacy = field.legacy as Record<string, string>;
      if (!known) next.legacy = { ...(next.legacy ?? {}), type: rawType };
      fields.push(next);
    }

    const createdAt = isoOr(record.createdAt, seedTimestamp);
    const schema: Schema = {
      id,
      name,
      api,
      kind,
      icon: text(record.icon, "file"),
      description: text(record.description),
      version:
        typeof record.version === "number" && record.version > 0
          ? record.version
          : 1,
      fields,
      createdAt,
      updatedAt: isoOr(record.updatedAt, createdAt),
    };
    const rawTitleField = text(record.titleField);
    schema.titleField =
      fields.find((field) => field.name === rawTitleField)?.key ??
      fields.find((field) => field.key === rawTitleField)?.key ??
      titleFieldFor(fields);
    if (isRecord(record.legacy)) schema.legacy = record.legacy as Record<string, string>;
    if (kind !== rawKind) {
      schema.legacy = { ...(schema.legacy ?? {}), kind: rawKind };
    }

    byName.set(name, id);
    byApi.set(api, id);
    return schema;
  });

  if (!schemas.length) {
    return createSeedSnapshot(seed);
  }

  const lookup: SchemaLookup = {
    byId: new Map(schemas.map((schema) => [schema.id, schema])),
    byName,
    byApi,
  };

  // Resolve relation/component references from display names to schema ids.
  for (const schema of schemas) {
    for (const field of schema.fields) {
      if (field.target) {
        field.target = resolveSchemaRef(lookup, field.target) ?? field.target;
      }
      if (field.component) {
        field.component =
          resolveSchemaRef(lookup, field.component) ?? field.component;
      }
      if (field.components) {
        field.components = field.components.map(
          (component) => resolveSchemaRef(lookup, component) ?? component,
        );
      }
    }
  }

  const config = migrateConfig(raw.config, seed.config);
  const assets = migrateAssets(raw.assets, seed.assets);
  const assetIndex = buildAssetIndex(assets);

  const rawEntries = Array.isArray(raw.entries) ? raw.entries : [];
  const usedEntryIds = new Set<string>();
  const idMap = new Map<string, string>();
  const baseEntries: Array<{
    id: string;
    oldId: string;
    type: string;
    title: string;
    status: EntryStatus;
    authorId: string;
    locale: string;
    createdAt: string;
    updatedAt: string;
    rawData: unknown;
  }> = [];
  const targets: LabelTarget[] = [];

  rawEntries.forEach((rawEntry, index) => {
    const record: LegacyLike = isRecord(rawEntry) ? rawEntry : {};
    const oldId =
      typeof record.id === "string" || typeof record.id === "number"
        ? String(record.id)
        : `entry-${index + 1}`;
    let id = typeof record.id === "string" ? record.id : `entry-${oldId}`;
    if (usedEntryIds.has(id)) id = `${id}-${index + 1}`;
    usedEntryIds.add(id);
    idMap.set(oldId, id);

    const rawType = text(record.type);
    const type =
      resolveSchemaRef(lookup, rawType) ?? schemas[0].id;
    const title =
      text(record.title) ||
      (typeof record.id === "number" ? String(record.id) : "Untitled");
    const createdAt = isoOr(record.createdAt, nowIso());
    const sourceData = isRecord(record.data) ? record.data : {};
    const sourceStatus =
      text(record.status) || text(sourceData.status);
    baseEntries.push({
      id,
      oldId,
      type,
      title,
      status: isEntryStatus(sourceStatus) ? sourceStatus : "Draft",
      authorId: resolveAuthor(text(record.author), config.users),
      locale: text(record.locale, "en"),
      createdAt,
      updatedAt: isoOr(
        record.updatedAt,
        parseLegacyDate(text(record.updated)) ?? nowIso(),
      ),
      rawData: record.data,
    });
    targets.push({ id, type, title });
  });

  const resolveRelation = buildLabelIndex(targets);

  const entries: Entry[] = baseEntries.map((base) => {
    const sourceRecord: LegacyLike = isRecord(base.rawData) ? base.rawData : {};
    const schema = lookup.byId.get(base.type);
    const data = migrateEntryData(base.id, schema, base.rawData, {
      resolveAsset: (raw) => assetIndex.get(raw.trim().toLowerCase()),
      resolveRelation,
      lookup,
      entryIds: idMap,
    });
    const rawStatus = text(sourceRecord.status);
    if (rawStatus && !isEntryStatus(rawStatus)) {
      data[internalKeyFor("status")] = rawStatus;
    }
    return {
      id: base.id,
      type: base.type,
      title: deriveEntryTitle(schema, data, base.title),
      status: base.status,
      authorId: base.authorId,
      locale: base.locale,
      createdAt: base.createdAt,
      updatedAt: base.updatedAt,
      data,
      version: 1,
      translationGroupId: "",
    };
  });

  const legacyRole = text(raw.role);
  const role: RoleId = config.roles.some((item) => item.id === legacyRole)
    ? legacyRole
    : defaultRoleId(config.roles);

  const previousMigrations = Array.isArray(raw.migrations)
    ? (raw.migrations as WorkspaceMigration[])
    : [];

  return {
    version: WORKSPACE_VERSION,
    schemas,
    entries,
    assets,
    apiClients: cloneData(seed.apiClients),
    webhooks: cloneData(seed.webhooks),
    config,
    role,
    migrations: [
      ...previousMigrations,
      {
        version: WORKSPACE_VERSION,
        appliedAt: nowIso(),
        note,
      },
    ],
  };
}

/**
 * Migrates the pre-v2 `forma-schemas` / `forma-entries` / `forma-role`
 * payloads. Legacy keys are left untouched so the previous state stays
 * available as a rollback copy.
 */
export function migrateLegacyWorkspace(
  legacy: LegacyWorkspace,
  seed: WorkspaceSeed,
): WorkspaceSnapshot {
  const schemas = Array.isArray(legacy.schemas)
    ? legacy.schemas.map((schema, index) => normalizeLegacySchema(schema, index))
    : cloneData(seed.schemas);
  const migrated = migrateV2Workspace(
    {
      version: 2,
      schemas,
      entries: Array.isArray(legacy.entries) ? legacy.entries : [],
      assets: cloneData(seed.assets),
      config: cloneData(seed.config),
      role: legacy.role,
    },
    seed,
    "Migrated from forma-schemas / forma-entries / forma-role",
  );
  return migrated;
}

/**
 * Upgrades a version 3 payload. Schema and entry shapes are kept as written;
 * roles gain stable ids and permissions (with user references remapped), entry
 * titles are recomputed from their title field, and the API client and webhook
 * collections are seeded.
 */
function migrateV3Workspace(
  raw: MigrationInput,
  seed: WorkspaceSeed,
  note: string,
): WorkspaceSnapshot {
  const schemas = (Array.isArray(raw.schemas) ? raw.schemas : []).filter(
    (item): item is Schema =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      Array.isArray(item.fields),
  );
  if (!schemas.length) return createSeedSnapshot(seed);

  const byId = new Map(schemas.map((schema) => [schema.id, schema]));
  const entries = (Array.isArray(raw.entries) ? raw.entries : [])
    .filter(
      (item): item is Entry => isRecord(item) && typeof item.id === "string",
    )
    .map((entry) => {
      const data = isRecord(entry.data)
        ? (entry.data as ContentValues)
        : {};
      return {
        ...entry,
        title: deriveEntryTitle(byId.get(entry.type), data, entry.title),
      };
    });

  const config = migrateConfig(raw.config, seed.config);
  const role = text(raw.role);
  const previousMigrations = Array.isArray(raw.migrations)
    ? (raw.migrations as WorkspaceMigration[])
    : [];

  return {
    version: WORKSPACE_VERSION,
    schemas,
    entries,
    assets: Array.isArray(raw.assets)
      ? (raw.assets as Asset[])
      : cloneData(seed.assets),
    apiClients: cloneData(seed.apiClients),
    webhooks: cloneData(seed.webhooks),
    config,
    role: config.roles.some((item) => item.id === role)
      ? role
      : defaultRoleId(config.roles),
    migrations: [
      ...previousMigrations,
      { version: WORKSPACE_VERSION, appliedAt: nowIso(), note },
    ],
  };
}

/**
 * Version 4 payload: read as written, then repaired in place. Nothing is
 * dropped; the previous storage key stays untouched as a rollback copy.
 */
function migrateV4Workspace(
  raw: MigrationInput,
  seed: WorkspaceSeed,
  note: string,
): WorkspaceSnapshot {
  const schemas = (Array.isArray(raw.schemas) ? raw.schemas : []).filter(
    (item): item is Schema =>
      isRecord(item) &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      Array.isArray(item.fields),
  );
  if (!schemas.length) return createSeedSnapshot(seed);

  const config = migrateConfig(raw.config, seed.config);
  const role = text(raw.role);
  const previousMigrations = Array.isArray(raw.migrations)
    ? (raw.migrations as WorkspaceMigration[])
    : [];

  return {
    version: WORKSPACE_VERSION,
    schemas,
    entries: (Array.isArray(raw.entries) ? raw.entries : []).filter(
      (item): item is Entry =>
        isRecord(item) && typeof item.id === "string",
    ),
    assets: Array.isArray(raw.assets)
      ? (raw.assets as Asset[])
      : cloneData(seed.assets),
    apiClients: Array.isArray(raw.apiClients)
      ? (raw.apiClients as ApiClient[])
      : cloneData(seed.apiClients),
    webhooks: Array.isArray(raw.webhooks)
      ? (raw.webhooks as Webhook[])
      : cloneData(seed.webhooks),
    config,
    role: config.roles.some((item) => item.id === role)
      ? role
      : defaultRoleId(config.roles),
    migrations: [
      ...previousMigrations,
      { version: WORKSPACE_VERSION, appliedAt: nowIso(), note },
    ],
  };
}

/**
 * Rewrites dotted identifiers (e.g. `sections.hero`) into backend-safe ids and
 * api values, and points every reference at the new id. Old ids are kept as
 * aliases so stored relation, component and block references still resolve.
 */
function repairSchemaIdentifiers(schemas: Schema[]): {
  schemas: Schema[];
  refs: Map<string, string>;
} {
  const refs = new Map<string, string>();
  const usedApis = new Set<string>();

  const renamed = schemas.map((schema) => {
    const oldId = schema.id;
    const newId = SCHEMA_ID_PATTERN.test(oldId)
      ? oldId
      : backendApiId(oldId);
    let newApi = backendApiId(schema.api || newId);
    if (usedApis.has(newApi)) {
      let suffix = 2;
      while (usedApis.has(`${newApi}-${suffix}`)) suffix += 1;
      newApi = `${newApi}-${suffix}`;
    }
    usedApis.add(newApi);

    refs.set(oldId, newId);
    if (schema.api) refs.set(schema.api, newId);
    refs.set(newApi, newId);

    return { ...schema, id: newId, api: newApi };
  });

  const repaired = renamed.map((schema) => {
    const fields = schema.fields.map((field) => {
      const next: FieldDef = { ...field };
      if (field.target) next.target = refs.get(field.target) ?? field.target;
      if (field.component) {
        next.component = refs.get(field.component) ?? field.component;
      }
      if (field.components) {
        next.components = field.components.map(
          (component) => refs.get(component) ?? component,
        );
      }
      return next;
    });
    const validTitle =
      schema.titleField &&
      fields.some((field) => field.key === schema.titleField);
    return {
      ...schema,
      fields,
      titleField: validTitle ? schema.titleField : titleFieldFor(fields),
    };
  });

  return { schemas: repaired, refs };
}

/** Rewrites stored block component references after a schema id change. */
function remapDataReferences(
  data: ContentValues,
  refs: Map<string, string>,
): ContentValues {
  const cloned = cloneData(data);
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isRecord(value)) return;
    if (typeof value.component === "string") {
      const mapped = refs.get(value.component);
      if (mapped) value.component = mapped;
    }
    for (const nested of Object.values(value)) visit(nested);
  };
  visit(cloned);
  return cloned;
}

/** Applies the identifier repair and recomputes entry titles. */
function repairSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  const { schemas, refs } = repairSchemaIdentifiers(snapshot.schemas);
  const byId = new Map(schemas.map((schema) => [schema.id, schema]));
  const entries = snapshot.entries.map((entry) => {
    const type = refs.get(entry.type) ?? entry.type;
    const data = isRecord(entry.data)
      ? remapDataReferences(entry.data as ContentValues, refs)
      : {};
    return {
      ...entry,
      type,
      data,
      title: deriveEntryTitle(byId.get(type), data, entry.title),
    };
  });
  return { ...snapshot, version: WORKSPACE_VERSION, schemas, entries };
}

/**
 * Restores a stored payload. Version 5 payloads are read as written (never
 * re-migrated, so ids stay stable); version 4 is read and repaired; version 3,
 * version 2 and legacy collections are migrated and then repaired.
 */
export function restoreSnapshot(
  raw: unknown,
  seed: WorkspaceSeed,
): { snapshot: WorkspaceSnapshot; migrated: boolean } {
  if (!isRecord(raw)) {
    throw new Error("Workspace payload is not an object");
  }

  if (raw.version === WORKSPACE_VERSION || raw.version === 5) {
    if (!Array.isArray(raw.schemas) || !Array.isArray(raw.entries)) {
      throw new Error("Workspace payload is missing collections");
    }
    const schemas = raw.schemas.filter(
      (item): item is Schema =>
        isRecord(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        Array.isArray(item.fields),
    );
    if (!schemas.length) {
      throw new Error("Workspace payload has no content types");
    }
    const entries = raw.entries.filter(
      (item): item is Entry =>
        isRecord(item) && typeof item.id === "string",
    );

    // The config drives the role gate, so an unusable one falls back to seed.
    const config = migrateConfig(raw.config, seed.config);
    const role = text(raw.role);
    const snapshot: WorkspaceSnapshot = {
      version: WORKSPACE_VERSION,
      schemas,
      entries,
      assets: Array.isArray(raw.assets) ? (raw.assets as Asset[]) : [],
      apiClients: Array.isArray(raw.apiClients)
        ? (raw.apiClients as ApiClient[])
        : [],
      webhooks: Array.isArray(raw.webhooks)
        ? (raw.webhooks as Webhook[])
        : [],
      config,
      role: config.roles.some((item) => item.id === role)
        ? role
        : defaultRoleId(config.roles),
      migrations: Array.isArray(raw.migrations)
        ? (raw.migrations as WorkspaceMigration[])
        : [],
    };
    if (raw.version === WORKSPACE_VERSION) {
      return { snapshot, migrated: false };
    }
    return {
      snapshot: {
        ...snapshot,
        entries: withEntryMetadata(snapshot.entries, snapshot.schemas),
        migrations: [
          ...snapshot.migrations,
          {
            version: WORKSPACE_VERSION,
            appliedAt: nowIso(),
            note: "Migrated workspace snapshot from version 5: added entry version, translation group and publication metadata",
          },
        ],
      },
      migrated: true,
    };
  }

  if (raw.version === 4) {
    const snapshot = repairSnapshot(
      migrateV4Workspace(
        raw as MigrationInput,
        seed,
        "Migrated workspace snapshot from version 4: renamed dotted API identifiers",
      ),
    );
    return {
      snapshot: {
        ...snapshot,
        entries: withEntryMetadata(snapshot.entries, snapshot.schemas),
      },
      migrated: true,
    };
  }

  if (raw.version === 3) {
    const snapshot = repairSnapshot(
      migrateV3Workspace(
        raw as MigrationInput,
        seed,
        "Migrated workspace snapshot from version 3",
      ),
    );
    return {
      snapshot: {
        ...snapshot,
        entries: withEntryMetadata(snapshot.entries, snapshot.schemas),
      },
      migrated: true,
    };
  }

  if (raw.version === 2) {
    const snapshot = repairSnapshot(
      migrateV2Workspace(
        raw as MigrationInput,
        seed,
        "Migrated workspace snapshot from version 2",
      ),
    );
    return {
      snapshot: {
        ...snapshot,
        entries: withEntryMetadata(snapshot.entries, snapshot.schemas),
      },
      migrated: true,
    };
  }

  const snapshot = repairSnapshot(migrateLegacyWorkspace(raw, seed));
  return {
    snapshot: {
      ...snapshot,
      entries: withEntryMetadata(snapshot.entries, snapshot.schemas),
    },
    migrated: true,
  };
}
