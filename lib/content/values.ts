import {
  FIELD_TYPES,
  type AssetRef,
  type BlockInstance,
  type ContentValue,
  type ContentValues,
  type EntryRef,
  type FieldDef,
  type FieldType,
} from "@/types/content";

/**
 * Keys starting with this prefix carry values the typed model could not
 * represent. They are persisted verbatim, never edited, and skipped by the
 * form schema and the preview renderer.
 */
const INTERNAL_KEY_PREFIX = "__";

export function isInternalKey(key: string): boolean {
  return key.startsWith(INTERNAL_KEY_PREFIX);
}

/** Builds the preserved-value key for a field, e.g. `__legacyStatus`. */
export function internalKeyFor(name: string): string {
  const sanitized = name.replace(/[^A-Za-z0-9]+/g, " ").trim();
  const pascal = sanitized
    .split(" ")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("");
  return `${INTERNAL_KEY_PREFIX}legacy${pascal}`;
}

export function isFieldType(value: string): value is FieldType {
  return (FIELD_TYPES as readonly string[]).includes(value);
}

/** Stable machine key derived from a display label, e.g. "Full name" -> "full_name". */
export function fieldKeyFromLabel(label: string): string {
  const key = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return key || "field";
}

/** Derives a field key that is unique within a schema, suffixing on conflict. */
export function uniqueFieldKey(
  fields: Array<{ key: string }>,
  label: string,
): string {
  const base = fieldKeyFromLabel(label);
  const taken = new Set(fields.map((field) => field.key));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

/** Creates a stable record id for new content. */
export function createId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  fallbackBlockCounter += 1;
  return `id-runtime-${fallbackBlockCounter}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function splitListValue(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function parseLegacyBoolean(raw: string): boolean | undefined {
  const normalized = raw.trim().toLowerCase();
  if (["true", "yes", "1", "on"].includes(normalized)) return true;
  if (["false", "no", "0", "off"].includes(normalized)) return false;
  return undefined;
}

function parseLegacyNumber(raw: string): number | undefined {
  if (raw.trim() === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export type LegacyCoerceOptions = {
  resolveAsset?: (raw: string) => AssetRef | undefined;
  resolveRelation?: (raw: string, field: FieldDef) => EntryRef;
};

/**
 * Coerces one legacy string value to the typed value for its field.
 * Returns `undefined` when the value cannot be represented; callers then
 * preserve the raw string under an internal `__legacy*` key.
 */
export function coerceLegacyValue(
  field: FieldDef,
  raw: string,
  options: LegacyCoerceOptions = {},
): ContentValue | undefined {
  switch (field.type) {
    case "Boolean":
      return parseLegacyBoolean(raw);
    case "Number":
    case "Decimal":
      return parseLegacyNumber(raw);
    case "Multi-select":
    case "Checkbox":
      return splitListValue(raw);
    case "Media":
      return options.resolveAsset?.(raw);
    case "Multiple Media": {
      const refs = splitListValue(raw)
        .map((name) => options.resolveAsset?.(name))
        .filter((ref): ref is AssetRef => Boolean(ref));
      return refs.length > 0 ? refs : undefined;
    }
    case "Relation":
      if (field.cardinality === "many") {
        return splitListValue(raw).map((label) =>
          options.resolveRelation?.(label, field) ?? {
            id: null,
            label,
            type: field.target,
          },
        );
      }
      return (
        options.resolveRelation?.(raw, field) ?? {
          id: null,
          label: raw,
          type: field.target,
        }
      );
    case "JSON":
      return parseJsonValue(raw);
    case "Component":
    case "Dynamic Zone":
      return undefined;
    default:
      return raw;
  }
}

export function parseJsonValue(raw: string): ContentValue | undefined {
  try {
    return JSON.parse(raw) as ContentValue;
  } catch {
    return undefined;
  }
}

export function parseLegacyComponent(raw: string): ContentValues | undefined {
  const parsed = parseJsonValue(raw);
  return isRecord(parsed) ? (parsed as ContentValues) : undefined;
}

/**
 * Parses a legacy Dynamic Zone payload into block instances. Block ids are
 * assigned once, from the entry id and the position at migration time; after
 * migration ids are never recomputed.
 */
export function parseBlockArray(
  raw: unknown,
  entryId: string,
): BlockInstance[] | undefined {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(value)) return undefined;

  return value.map((item, ordinal) => {
    const record = isRecord(item) ? item : {};
    const fieldsSource = record.fields ?? record.data;
    const fields = isRecord(fieldsSource)
      ? (fieldsSource as ContentValues)
      : isRecord(record)
        ? (record as ContentValues)
        : {};
    return {
      id:
        typeof record.id === "string" && record.id.length > 0
          ? record.id
          : `blk-${entryId}-${ordinal}`,
      component:
        typeof record.component === "string"
          ? record.component
          : typeof record.type === "string"
            ? record.type
            : "Unknown",
      fields,
    };
  });
}

let fallbackBlockCounter = 0;

/** Creates a block id for blocks added at runtime. */
export function createBlockId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  fallbackBlockCounter += 1;
  return `blk-runtime-${fallbackBlockCounter}`;
}

export function formatContentValue(value: ContentValue | undefined): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => formatContentValue(item as ContentValue))
      .filter((item) => item.length > 0)
      .join(", ");
  }
  if ("label" in value && typeof value.label === "string") return value.label;
  if ("alt" in value && typeof value.alt === "string") return value.alt;
  if ("id" in value && typeof value.id === "string") return value.id;
  if ("component" in value && "fields" in value) {
    return `${value.component} block`;
  }
  return JSON.stringify(value);
}

export function isEmptyContentValue(value: ContentValue | undefined): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Empty `data` object for a content type, used for new entries. */
export function buildDefaultData(fields: FieldDef[]): ContentValues {
  const data: ContentValues = {};
  for (const field of fields) {
    if (isInternalKey(field.key)) continue;
    switch (field.type) {
      case "Boolean":
        data[field.key] = false;
        break;
      case "Number":
      case "Decimal":
      case "Media":
      case "Relation":
      case "JSON":
        data[field.key] = null;
        break;
      case "Multiple Media":
      case "Multi-select":
      case "Checkbox":
      case "Dynamic Zone":
        data[field.key] = [];
        break;
      case "Component":
        data[field.key] = {};
        break;
      default:
        data[field.key] = field.cardinality === "many" ? [] : "";
    }
  }
  return data;
}
