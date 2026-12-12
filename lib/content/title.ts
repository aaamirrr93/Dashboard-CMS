import type { ContentValues, Entry, FieldDef, Schema } from "@/types/content";
import { formatContentValue, isInternalKey } from "./values";

const TEXT_LIKE = ["Text", "UID", "Email", "URL"];

/**
 * Default `Schema.titleField`: the first required text-like field, else the
 * first text-like field. Returns `undefined` when the schema has none yet.
 */
export function defaultTitleField(fields: FieldDef[]): string | undefined {
  const usable = fields.filter((field) => !isInternalKey(field.key));
  return (
    usable.find(
      (field) => field.required && TEXT_LIKE.includes(field.type),
    )?.key ?? usable.find((field) => TEXT_LIKE.includes(field.type))?.key
  );
}

/**
 * The single source of `Entry.title`: the value of the schema's title field.
 *
 * Every save path (including the store and the migrations) calls this, so the
 * duplicated title can never drift from `Entry.data[Schema.titleField]`.
 */
export function deriveEntryTitle(
  schema: Pick<Schema, "titleField" | "fields"> | undefined,
  data: ContentValues,
  fallback = "",
): string {
  const fields = schema?.fields ?? [];
  const key =
    schema?.titleField ??
    fields.find(
      (field) => !isInternalKey(field.key) && TEXT_LIKE.includes(field.type),
    )?.key ??
    fields.find((field) => !isInternalKey(field.key))?.key;
  const value = key ? data[key] : undefined;
  const title = formatContentValue(value).trim();
  return title || fallback;
}

/** Recomputes every entry title against the current schemas. */
export function withDerivedTitles(
  entries: Entry[],
  schemas: Schema[],
): Entry[] {
  const byId = new Map(schemas.map((schema) => [schema.id, schema]));
  return entries.map((entry) => ({
    ...entry,
    title: deriveEntryTitle(byId.get(entry.type), entry.data, entry.title),
  }));
}
