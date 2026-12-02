/**
 * Canonical typed content model for the workspace.
 *
 * This module is the single source of truth for the shape of persisted content.
 * `types/workspace.ts` still carries the legacy presentation types while the
 * call sites migrate; once the store refactor lands it re-exports from here.
 */

export const FIELD_TYPES = [
  "Text",
  "Textarea",
  "Rich Text",
  "Number",
  "Decimal",
  "Boolean",
  "Date",
  "DateTime",
  "Email",
  "URL",
  "Color",
  "Select",
  "Multi-select",
  "Radio",
  "Checkbox",
  "Media",
  "Multiple Media",
  "Relation",
  "JSON",
  "UID",
  "Component",
  "Dynamic Zone",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const ENTRY_STATUSES = [
  "Draft",
  "In Review",
  "Scheduled",
  "Published",
  "Archived",
] as const;

export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const SCHEMA_KINDS = [
  "Collection Type",
  "Single Type",
  "Component",
] as const;

export type SchemaKind = (typeof SCHEMA_KINDS)[number];

export const MEDIA_KINDS = ["Image", "Document", "Video", "Audio"] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];

/** A reference to an asset, never a copy of the binary or its src string. */
export type AssetRef = {
  id: string;
  alt?: string;
};

/**
 * A relation target. `id` is `null` when a migrated legacy value could not be
 * resolved to a real entry; the label is kept so nothing is lost.
 */
export type EntryRef = {
  id: string | null;
  label: string;
  /** `Schema.id` of the referenced entry's content type. */
  type?: string;
};

export type ContentValues = { [key: string]: ContentValue };

export type BlockInstance = {
  id: string;
  component: string;
  fields: ContentValues;
};

export type ContentValue =
  | string
  | number
  | boolean
  | null
  | AssetRef
  | EntryRef
  | EntryRef[]
  | BlockInstance[]
  | ContentValues
  | ContentValue[];

export type FieldDef = {
  /**
   * Stable machine key (lowercase snake_case). `Entry.data` is keyed by this,
   * never by the display label, so renaming a field keeps existing values.
   */
  key: string;
  /** Display label shown to editors. */
  name: string;
  type: FieldType;
  required?: boolean;
  localized?: boolean;
  help?: string;
  /** Allowed values for Select / Multi-select / Radio / Checkbox. */
  options?: string[];
  /** `Schema.id` of the related collection for Relation fields. */
  target?: string;
  cardinality?: "one" | "many";
  /** Numeric bounds for Number / Decimal. */
  min?: number;
  max?: number;
  /** String bounds for text-like fields. */
  minLength?: number;
  maxLength?: number;
  /** Decimal places for Decimal fields. */
  precision?: number;
  /** Whether a Media field accepts more than one asset. */
  multiple?: boolean;
  /** `Schema.id` of the single nested component for Component fields. */
  component?: string;
  /** Allowed `Schema.id` values for Dynamic Zone blocks. */
  components?: string[];
  mediaTypes?: MediaKind[];
  /** Preserved metadata that had no typed home during migration. */
  legacy?: Record<string, string>;
};

export type Schema = {
  /** Stable identity used by entries, relations and blocks. */
  id: string;
  name: string;
  api: string;
  kind: SchemaKind;
  icon: string;
  description: string;
  /** Definition version, starting at 1 for migrated schemas. */
  version: number;
  /** `FieldDef.key` used as the entry title in editors and lists. */
  titleField?: string;
  fields: FieldDef[];
  createdAt: string;
  updatedAt: string;
  legacy?: Record<string, string>;
};

export type Entry = {
  id: string;
  /** `Schema.id` of the entry's content type. */
  type: string;
  title: string;
  status: EntryStatus;
  /** `WorkspaceUser.id` of the author. */
  authorId: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
  /** Values keyed by `FieldDef.key`. */
  data: ContentValues;
};

export type Asset = {
  id: string;
  name: string;
  type: MediaKind;
  sizeBytes: number;
  mimeType: string;
  color: string;
  art: string;
  alt: string;
  createdAt: string;
  updatedAt: string;
  url?: string;
};

export type RoleId = string;

export type WorkspaceRole = {
  id: RoleId;
  name: string;
  description?: string;
};

export type LocaleDirection = "ltr" | "rtl";

export type Locale = {
  code: string;
  label: string;
  direction: LocaleDirection;
  fallback: string | null;
  enabled: boolean;
};

export type MenuItem = {
  id: string;
  label: string;
  href: string;
  children: MenuItem[];
};

export type MenuDefinition = {
  id: string;
  name: string;
  description?: string;
  locale: string;
  items: MenuItem[];
};

export type WorkspaceUser = {
  id: string;
  name: string;
  email: string;
  roleId: RoleId;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
};

export type WorkspaceSettings = {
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

export type WorkspaceConfig = {
  roles: WorkspaceRole[];
  locales: Locale[];
  menus: MenuDefinition[];
  users: WorkspaceUser[];
  settings: WorkspaceSettings;
};

export type WorkspaceMigration = {
  version: number;
  appliedAt: string;
  note: string;
};

/** The full persisted workspace payload. */
export type WorkspaceSnapshot = {
  version: number;
  schemas: Schema[];
  entries: Entry[];
  assets: Asset[];
  config: WorkspaceConfig;
  role: RoleId;
  migrations: WorkspaceMigration[];
};
