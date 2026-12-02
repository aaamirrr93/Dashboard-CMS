import { z } from "zod";
import type {
  ContentValues,
  FieldDef,
  Schema,
} from "@/types/content";
import { buildDefaultData, isInternalKey } from "@/lib/content/values";

const assetRefSchema = z.object({
  id: z.string().min(1),
  alt: z.string().optional(),
});

const entryRefSchema = z.object({
  id: z.number().nullable(),
  label: z.string(),
  type: z.string().optional(),
});

const blockInstanceSchema = z.object({
  id: z.string().min(1),
  component: z.string().min(1),
  fields: z.record(z.string(), z.unknown()),
});

function requiredMessage(field: FieldDef): string {
  return `${field.name} is required`;
}

function stringFieldSchema(field: FieldDef): z.ZodTypeAny {
  let base = z.string();

  if (field.type === "Email") {
    base = base.email("Enter a valid email address");
  }
  if (field.type === "URL") {
    base = base.url("Enter a valid URL, including https://");
  }
  if (field.required) {
    base = base.min(1, requiredMessage(field));
  }
  if (typeof field.minLength === "number" && field.minLength > 0) {
    base = base.min(
      field.minLength,
      `Use at least ${field.minLength} characters`,
    );
  }
  if (typeof field.maxLength === "number") {
    base = base.max(
      field.maxLength,
      `Use at most ${field.maxLength} characters`,
    );
  }

  if (field.required) return base;
  return z.union([z.literal(""), base]).optional();
}

function numberFieldSchema(field: FieldDef): z.ZodTypeAny {
  let base = z.number();
  if (typeof field.min === "number") base = base.min(field.min);
  if (typeof field.max === "number") base = base.max(field.max);
  return field.required ? base : base.nullish();
}

function listFieldSchema(field: FieldDef, item: z.ZodTypeAny): z.ZodTypeAny {
  const base = z.array(item);
  if (field.required) return base.min(1, requiredMessage(field));
  return base.optional();
}

function fieldSchema(field: FieldDef): z.ZodTypeAny {
  switch (field.type) {
    case "Boolean":
      return field.required ? z.boolean() : z.boolean().nullish();
    case "Number":
    case "Decimal":
      return numberFieldSchema(field);
    case "Media":
      return field.required
        ? assetRefSchema
        : assetRefSchema.nullish();
    case "Multiple Media":
      return listFieldSchema(field, assetRefSchema);
    case "Relation":
      if (field.cardinality === "many") {
        return listFieldSchema(field, entryRefSchema);
      }
      return field.required
        ? entryRefSchema
        : entryRefSchema.nullish();
    case "Select":
    case "Radio":
      if (field.options?.length) {
        const allowed = new Set(field.options);
        const base = z.string().refine(
          (value) => value === "" || allowed.has(value),
          `${field.name} must be one of the configured options`,
        );
        return field.required ? base.refine(Boolean, requiredMessage(field)) : base.optional();
      }
      return stringFieldSchema(field);
    case "Multi-select":
    case "Checkbox":
      return listFieldSchema(field, z.string());
    case "JSON":
      return z.unknown().optional();
    case "Component":
      return z.record(z.string(), z.unknown()).optional();
    case "Dynamic Zone":
      return listFieldSchema(field, blockInstanceSchema);
    default:
      return stringFieldSchema(field);
  }
}

/**
 * Form-side alias for entry data. React Hook Form derives recursive field
 * paths from the value type, and the recursive `ContentValues` union makes
 * those paths infinitely deep; the editor keeps the precise type on the data
 * object and uses this shallow shape for the form instance.
 */
export type EntryFormValues = Record<string, unknown>;

/**
 * Builds the validator for an entry's `data` object from its content type.
 *
 * Internal `__`-prefixed keys are never part of the shape, so preserved legacy
 * values can never surface as editor fields. Editing merges validated field
 * values over the existing data, so internal keys survive saves.
 */
export function buildContentSchema(schema: Schema) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of schema.fields) {
    if (isInternalKey(field.name)) continue;
    shape[field.name] = fieldSchema(field);
  }
  return z.looseObject(shape) as unknown as z.ZodType<ContentValues>;
}

/** Default `data` object for a new entry of the given content type. */
export function buildContentDefaults(schema: Schema): ContentValues {
  return buildDefaultData(schema.fields);
}
