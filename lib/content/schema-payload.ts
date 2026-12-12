import { MEDIA_KINDS, type FieldDef, type FieldType, type MediaKind, type Schema, type SchemaKind } from "@/types/content";

/**
 * Wire shapes for the backend's schema endpoints.
 *
 * The backend rejects unknown JSON properties, so these payloads only carry
 * the properties that apply to a field type and never the client-managed
 * `createdAt` / `updatedAt` timestamps.
 */

export const SCHEMA_API_PATTERN = /^[a-z][a-z0-9-]{1,63}$/;

/** Resolved by the backend's public and admin route segments. */
export const RESERVED_SCHEMA_APIS = [
  "admin",
  "api",
  "auth",
  "components",
  "content-types",
  "entries",
  "health",
  "locales",
  "media",
  "menus",
  "permissions",
  "roles",
  "settings",
  "users",
] as const;

const RESERVED = new Set<string>(RESERVED_SCHEMA_APIS);

export function isReservedSchemaApi(value: string): boolean {
  return RESERVED.has(value.trim().toLowerCase());
}

export function isValidSchemaApi(value: string): boolean {
  const api = value.trim();
  return SCHEMA_API_PATTERN.test(api) && !isReservedSchemaApi(api);
}

/** Clear message for an invalid API identifier, or `null` when it is valid. */
export function schemaApiMessage(value: string): string | null {
  const api = value.trim();
  if (!api) return "API identifier is required";
  if (isReservedSchemaApi(api)) {
    return `"${api}" is reserved by the backend. Choose another identifier`;
  }
  if (!SCHEMA_API_PATTERN.test(api)) {
    return "Use 2-64 characters: lowercase letters, numbers and dashes. Start with a letter. No dots";
  }
  return null;
}

const OPTION_TYPES: readonly FieldType[] = [
  "Select",
  "Multi-select",
  "Radio",
  "Checkbox",
];
const TEXT_BOUND_TYPES: readonly FieldType[] = [
  "Text",
  "Textarea",
  "Rich Text",
  "Email",
  "URL",
  "Color",
  "UID",
];
const NUMBER_TYPES: readonly FieldType[] = ["Number", "Decimal"];
const MEDIA_TYPES: readonly FieldType[] = ["Media", "Multiple Media"];

export function supportsOptions(type: FieldType): boolean {
  return OPTION_TYPES.includes(type);
}

export function supportsTextBounds(type: FieldType): boolean {
  return TEXT_BOUND_TYPES.includes(type);
}

export function supportsNumberBounds(type: FieldType): boolean {
  return NUMBER_TYPES.includes(type);
}

export function isMediaField(type: FieldType): boolean {
  return MEDIA_TYPES.includes(type);
}

function trimmedOptions(field: FieldDef): string[] {
  const seen = new Set<string>();
  const options: string[] = [];
  for (const raw of field.options ?? []) {
    const value = raw.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    options.push(value);
  }
  return options;
}

function isFilled(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasEntries(value: Record<string, string> | undefined): boolean {
  return !!value && Object.keys(value).length > 0;
}

/** Problems that must be fixed before a field can be saved or sent. */
export function fieldConfigurationIssues(field: FieldDef): string[] {
  const issues: string[] = [];

  if (supportsOptions(field.type)) {
    const options = trimmedOptions(field);
    if (options.length === 0) {
      issues.push("Add at least one option.");
    } else if (options.length !== (field.options ?? []).length) {
      issues.push("Remove blank or duplicate options.");
    }
  }

  if (field.type === "Relation" && !isFilled(field.target)) {
    issues.push("Choose the related content type.");
  }

  if (field.type === "Component" && !isFilled(field.component)) {
    issues.push("Choose a component.");
  }

  if (
    field.type === "Dynamic Zone" &&
    (field.components ?? []).filter(isFilled).length === 0
  ) {
    issues.push("Choose at least one component.");
  }

  if (
    supportsNumberBounds(field.type) &&
    typeof field.min === "number" &&
    typeof field.max === "number" &&
    field.min > field.max
  ) {
    issues.push("The minimum must not be greater than the maximum.");
  }

  return issues;
}

export type FieldPayload = {
  key: string;
  name: string;
  type: FieldType;
  required?: boolean;
  localized?: boolean;
  help?: string;
  options?: string[];
  target?: string;
  cardinality?: "one" | "many";
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  precision?: number;
  multiple?: boolean;
  component?: string;
  components?: string[];
  mediaTypes?: MediaKind[];
  legacy?: Record<string, string>;
};

export type SchemaPayload = {
  uid: string;
  apiId: string;
  name: string;
  kind: SchemaKind;
  icon?: string;
  description?: string;
  titleField?: string;
  fields: FieldPayload[];
  legacy?: Record<string, string>;
};

/** Converts one field into the exact backend request shape. */
export function toFieldPayload(field: FieldDef): FieldPayload {
  const payload: FieldPayload = {
    key: field.key,
    name: field.name,
    type: field.type,
  };

  if (field.required) payload.required = true;
  if (field.localized) payload.localized = true;
  if (isFilled(field.help)) payload.help = field.help.trim();

  if (supportsOptions(field.type)) {
    const options = trimmedOptions(field);
    if (options.length > 0) payload.options = options;
  }

  if (field.type === "Relation") {
    if (isFilled(field.target)) payload.target = field.target.trim();
    payload.cardinality = field.cardinality === "many" ? "many" : "one";
  }

  if (supportsNumberBounds(field.type)) {
    if (typeof field.min === "number" && Number.isFinite(field.min)) {
      payload.min = field.min;
    }
    if (typeof field.max === "number" && Number.isFinite(field.max)) {
      payload.max = field.max;
    }
  }

  if (field.type === "Decimal" && typeof field.precision === "number") {
    payload.precision = field.precision;
  }

  if (supportsTextBounds(field.type)) {
    if (typeof field.minLength === "number" && field.minLength > 0) {
      payload.minLength = field.minLength;
    }
    if (typeof field.maxLength === "number" && field.maxLength > 0) {
      payload.maxLength = field.maxLength;
    }
  }

  if (isMediaField(field.type)) {
    if (field.type === "Multiple Media" || field.multiple) {
      payload.multiple = true;
    }
    const mediaTypes = (field.mediaTypes ?? []).filter(
      (kind): kind is MediaKind => MEDIA_KINDS.includes(kind),
    );
    if (mediaTypes.length > 0) payload.mediaTypes = mediaTypes;
  }

  if (field.type === "Component" && isFilled(field.component)) {
    payload.component = field.component.trim();
  }

  if (field.type === "Dynamic Zone") {
    const components = (field.components ?? []).filter(isFilled);
    if (components.length > 0) payload.components = components;
  }

  if (hasEntries(field.legacy)) payload.legacy = { ...field.legacy };

  return payload;
}

/** Converts a schema into the exact backend request shape. */
export function toSchemaPayload(schema: Schema): SchemaPayload {
  const payload: SchemaPayload = {
    uid: schema.id,
    apiId: schema.api,
    name: schema.name,
    kind: schema.kind,
    fields: schema.fields.map(toFieldPayload),
  };

  if (isFilled(schema.icon)) payload.icon = schema.icon;
  if (isFilled(schema.description)) payload.description = schema.description.trim();
  if (isFilled(schema.titleField)) payload.titleField = schema.titleField;
  if (hasEntries(schema.legacy)) payload.legacy = { ...schema.legacy };

  return payload;
}

/** Body of `PUT /content-types/{uid}/fields`. */
export function toFieldsRequest(schema: Schema): { fields: FieldPayload[] } {
  return { fields: schema.fields.map(toFieldPayload) };
}

export type SchemaUpdatePayload = Omit<SchemaPayload, "uid" | "kind">;

/**
 * Body of `PUT /content-types/{uid}` and `PUT /components/{uid}`. The backend
 * keeps `uid` and `kind` and rejects them here, so they are left out.
 */
export function toSchemaUpdatePayload(schema: Schema): SchemaUpdatePayload {
  const payload: SchemaUpdatePayload = {
    apiId: schema.api,
    name: schema.name,
    fields: schema.fields.map(toFieldPayload),
  };
  if (isFilled(schema.icon)) payload.icon = schema.icon;
  if (isFilled(schema.description)) payload.description = schema.description.trim();
  if (isFilled(schema.titleField)) payload.titleField = schema.titleField;
  if (hasEntries(schema.legacy)) payload.legacy = { ...schema.legacy };
  return payload;
}
