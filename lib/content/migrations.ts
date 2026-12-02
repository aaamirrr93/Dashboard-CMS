import {
  ENTRY_STATUSES,
  SCHEMA_KINDS,
  type Asset,
  type AssetRef,
  type ContentValues,
  type Entry,
  type EntryRef,
  type EntryStatus,
  type FieldDef,
  type RoleId,
  type Schema,
  type SchemaKind,
  type WorkspaceConfig,
  type WorkspaceMigration,
  type WorkspaceSnapshot,
} from "@/types/content";
import {
  coerceLegacyValue,
  internalKeyFor,
  isFieldType,
  isInternalKey,
  isRecord,
  parseBlockArray,
  parseJsonValue,
  parseLegacyComponent,
} from "./values";

export const WORKSPACE_VERSION = 2;
export const WORKSPACE_STORAGE_KEY = "forma-workspace-v2";
export const CORRUPT_BACKUP_KEY = "forma-workspace-v2-corrupt";

export const LEGACY_STORAGE_KEYS = {
  schemas: "forma-schemas",
  entries: "forma-entries",
  role: "forma-role",
} as const;

export type WorkspaceSeed = {
  schemas: Schema[];
  entries: Entry[];
  assets: Asset[];
  config: WorkspaceConfig;
};

export type LegacyWorkspace = {
  schemas?: unknown;
  entries?: unknown;
  role?: unknown;
};

type LegacyLike = Record<string, unknown>;

type LabelTarget = {
  id: number;
  type: string;
  title: string;
};

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

function cloneData<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function titleFieldFor(fields: FieldDef[]): string | undefined {
  const textLike = ["Text", "UID", "Email", "URL"];
  const preferred =
    fields.find((field) => field.required && textLike.includes(field.type)) ??
    fields.find((field) => textLike.includes(field.type)) ??
    fields[0];
  return preferred?.name;
}

function normalizeLegacyField(raw: unknown, index: number): FieldDef {
  const record: LegacyLike = isRecord(raw) ? raw : {};
  const name = text(record.name) || `Field ${index + 1}`;
  const rawType = text(record.type, "Text");
  const known = isFieldType(rawType);
  const field: FieldDef = {
    name,
    type: known ? rawType : "JSON",
  };
  if (record.required === true) field.required = true;
  if (record.localized === true) field.localized = true;
  if (typeof record.help === "string" && record.help) field.help = record.help;
  if (!known) field.legacy = { type: rawType };
  return field;
}

function normalizeLegacySchema(raw: unknown, index: number): Schema {
  const record: LegacyLike = isRecord(raw) ? raw : {};
  const name = text(record.name) || `Content type ${index + 1}`;
  const rawKind = text(record.kind, "Collection Type");
  const kind = (SCHEMA_KINDS as readonly string[]).includes(rawKind)
    ? (rawKind as SchemaKind)
    : "Collection Type";
  const fieldsSource = Array.isArray(record.fields) ? record.fields : [];
  const fields = fieldsSource.map((field, position) =>
    normalizeLegacyField(field, position),
  );
  const schema: Schema = {
    name,
    api: text(record.api) || name.toLowerCase().replace(/\s+/g, "-"),
    kind,
    icon: text(record.icon, "file"),
    description: text(record.description),
    version: 1,
    fields,
  };
  schema.titleField = titleFieldFor(fields);
  if (kind !== rawKind) schema.legacy = { kind: rawKind };
  return schema;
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

function migrateEntryData(
  entryId: number,
  schema: Schema | undefined,
  rawData: unknown,
  options: {
    resolveAsset: (raw: string) => AssetRef | undefined;
    resolveRelation: (raw: string, field: FieldDef) => EntryRef;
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
    if (isInternalKey(field.name)) continue;
    const rawValue = source[field.name];
    if (rawValue === undefined || rawValue === null || rawValue === "") {
      continue;
    }

    if (field.type === "Dynamic Zone") {
      const blocks = parseBlockArray(rawValue, entryId);
      if (blocks) data[field.name] = blocks;
      else data[internalKeyFor(field.name)] = textValue(rawValue);
      continue;
    }

    if (field.type === "Component") {
      const component =
        typeof rawValue === "string" ? parseLegacyComponent(rawValue) : undefined;
      if (component) data[field.name] = component;
      else data[internalKeyFor(field.name)] = textValue(rawValue);
      continue;
    }

    if (field.type === "JSON") {
      const parsed =
        typeof rawValue === "string"
          ? parseJsonValue(rawValue)
          : toContentValue(rawValue);
      if (parsed === undefined) data[internalKeyFor(field.name)] = textValue(rawValue);
      else data[field.name] = parsed;
      continue;
    }

    const coerced = coerceLegacyValue(field, textValue(rawValue), options);
    if (coerced === undefined) {
      data[internalKeyFor(field.name)] = textValue(rawValue);
    } else {
      data[field.name] = coerced;
    }
  }

  for (const [key, value] of Object.entries(source)) {
    if (isInternalKey(key) || knownNames.has(key)) continue;
    data[key] = toContentValue(value);
  }

  return data;
}

function coerceStatus(rawStatus: string): EntryStatus | undefined {
  return (ENTRY_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as EntryStatus)
    : undefined;
}

/** Preferred first-render role: Administrator when the config defines it. */
export function defaultRoleId(roles: WorkspaceConfig["roles"]): RoleId {
  const administrator = roles.find((role) => role.id === "Administrator");
  return administrator?.id ?? roles[0]?.id ?? "Administrator";
}

export function createSeedSnapshot(seed: WorkspaceSeed): WorkspaceSnapshot {
  return {
    version: WORKSPACE_VERSION,
    schemas: cloneData(seed.schemas),
    entries: cloneData(seed.entries),
    assets: cloneData(seed.assets),
    config: cloneData(seed.config),
    role: defaultRoleId(seed.config.roles),
    migrations: [],
  };
}

/**
 * Migrates the legacy `forma-schemas` / `forma-entries` / `forma-role`
 * payloads into a version 2 snapshot. Legacy keys are left untouched so the
 * previous state stays available as a rollback copy.
 */
export function migrateLegacyWorkspace(
  legacy: LegacyWorkspace,
  seed: WorkspaceSeed,
): WorkspaceSnapshot {
  const schemasSource = Array.isArray(legacy.schemas) ? legacy.schemas : null;
  const entriesSource = Array.isArray(legacy.entries) ? legacy.entries : null;

  const schemas = schemasSource
    ? schemasSource.map((schema, index) => normalizeLegacySchema(schema, index))
    : cloneData(seed.schemas);
  const assets = cloneData(seed.assets);
  const assetIndex = buildAssetIndex(assets);

  const rawEntries = (entriesSource ?? []) as unknown[];
  const targets: LabelTarget[] = [];
  const baseEntries: Array<{
    id: number;
    type: string;
    title: string;
    status: EntryStatus;
    author: string;
    locale: string;
    updated: string;
    rawData: unknown;
  }> = [];
  const usedIds = new Set<number>();
  let nextId = 1;

  for (const raw of rawEntries) {
    const record: LegacyLike = isRecord(raw) ? raw : {};
    let id =
      typeof record.id === "number" && Number.isFinite(record.id)
        ? record.id
        : nextId;
    while (usedIds.has(id)) id += 1;
    usedIds.add(id);
    nextId = Math.max(nextId, id + 1);

    const type = text(record.type, "Articles");
    const title =
      text(record.title) ||
      (typeof record.id === "number" ? String(record.id) : "");
    baseEntries.push({
      id,
      type,
      title,
      status: "Draft",
      author: text(record.author, "Unknown"),
      locale: text(record.locale, "en"),
      updated: text(record.updated),
      rawData: record.data,
    });
    targets.push({ id, type, title });
  }

  const resolveRelation = buildLabelIndex(targets);
  const schemasByName = new Map(schemas.map((schema) => [schema.name, schema]));

  const entries: Entry[] = baseEntries.map((base) => {
    const sourceRecord: LegacyLike = isRecord(base.rawData)
      ? base.rawData
      : {};
    const sourceStatus = text(sourceRecord.status);
    const status = coerceStatus(sourceStatus);
    const data = migrateEntryData(
      base.id,
      schemasByName.get(base.type),
      base.rawData,
      {
        resolveAsset: (raw) => assetIndex.get(raw.trim().toLowerCase()),
        resolveRelation,
      },
    );
    if (!status && sourceStatus) {
      data[internalKeyFor("status")] = sourceStatus;
    }
    return {
      id: base.id,
      type: base.type,
      title: base.title,
      status: status ?? "Draft",
      author: base.author,
      locale: base.locale,
      updated: base.updated,
      data,
    };
  });

  const legacyRole = text(legacy.role);
  const role: RoleId = seed.config.roles.some((item) => item.id === legacyRole)
    ? legacyRole
    : defaultRoleId(seed.config.roles);

  const migrations: WorkspaceMigration[] = [
    {
      version: WORKSPACE_VERSION,
      appliedAt: new Date().toISOString(),
      note: "Migrated from forma-schemas / forma-entries / forma-role",
    },
  ];

  return {
    version: WORKSPACE_VERSION,
    schemas,
    entries,
    assets,
    config: cloneData(seed.config),
    role,
    migrations,
  };
}

/**
 * Restores a stored payload. Version 2 payloads are read as written (never
 * re-migrated, so ids stay stable); anything else is treated as a legacy
 * payload and migrated.
 */
export function restoreSnapshot(
  raw: unknown,
  seed: WorkspaceSeed,
): { snapshot: WorkspaceSnapshot; migrated: boolean } {
  if (!isRecord(raw)) {
    throw new Error("Workspace payload is not an object");
  }

  if (raw.version === WORKSPACE_VERSION) {
    if (!Array.isArray(raw.schemas) || !Array.isArray(raw.entries)) {
      throw new Error("Workspace payload is missing collections");
    }
    const schemas = raw.schemas.filter(
      (item): item is Schema => isRecord(item) && typeof item.name === "string",
    );
    if (!schemas.length) {
      throw new Error("Workspace payload has no content types");
    }
    const entries = raw.entries.filter(
      (item): item is Entry => isRecord(item) && typeof item.id === "number",
    );

    // The config drives the role gate, so an unusable one falls back to seed.
    const config =
      isRecord(raw.config) &&
      Array.isArray(raw.config.roles) &&
      raw.config.roles.length > 0
        ? (raw.config as unknown as WorkspaceConfig)
        : cloneData(seed.config);
    const role = text(raw.role);
    const snapshot: WorkspaceSnapshot = {
      version: WORKSPACE_VERSION,
      schemas,
      entries,
      assets: Array.isArray(raw.assets) ? (raw.assets as Asset[]) : [],
      config,
      role: config.roles.some((item) => item.id === role)
        ? role
        : defaultRoleId(config.roles),
      migrations: Array.isArray(raw.migrations)
        ? (raw.migrations as WorkspaceMigration[])
        : [],
    };
    return { snapshot, migrated: false };
  }

  return { snapshot: migrateLegacyWorkspace(raw, seed), migrated: true };
}
