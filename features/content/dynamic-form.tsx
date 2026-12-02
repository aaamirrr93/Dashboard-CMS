"use client";

import { useFormContext } from "react-hook-form";
import {
  FormField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import {
  createBlockId,
  formatContentValue,
  isEmptyContentValue,
  splitListValue,
} from "@/lib/content/values";
import { componentSchemas } from "@/lib/seed-data";
import { type EntryFormValues } from "@/schemas/content";
import type {
  BlockInstance,
  ContentValue,
  ContentValues,
  FieldDef,
  FieldType,
} from "@/types/content";

const richTextActions = [
  { label: "Bold", glyph: "B", className: "font-bold", token: " **bold text** " },
  { label: "Italic", glyph: "I", className: "italic", token: " _emphasis_ " },
  { label: "Heading", glyph: "H", className: "", token: "\n## Heading\n" },
  { label: "List", glyph: "≡", className: "", token: "\n- List item" },
  {
    label: "Link",
    glyph: "↗",
    className: "",
    token: " [link](https://example.com)",
  },
];

const blockLibrary = componentSchemas.filter((component) =>
  component.api.startsWith("sections"),
);

const componentName = (id: string) =>
  componentSchemas.find((component) => component.id === id)?.name ?? id;

const fallbackSelectOptions = ["Design", "Engineering", "Editorial"];

function inputTypeFor(type: FieldType) {
  if (["Number", "Decimal"].includes(type)) return "number";
  if (type === "Date") return "date";
  if (type === "DateTime") return "datetime-local";
  if (type === "Email") return "email";
  if (type === "URL") return "url";
  if (type === "Color") return "color";
  return "text";
}

function asRecord(value: ContentValue | undefined) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

type BlockRow = {
  id: string;
  component: string;
  fields: ContentValues;
};

/**
 * Normalizes a Component or Dynamic Zone value into editable rows. Component
 * values are a single `{ component, fields }` object; Dynamic Zone values are
 * block instances with ids assigned when they were created.
 */
function blocksFor(field: FieldDef, value: ContentValue | undefined): BlockRow[] {
  const toRow = (record: Record<string, unknown>, fallbackId: string) => ({
    id: typeof record.id === "string" ? record.id : fallbackId,
    component:
      typeof record.component === "string" ? record.component : "Unknown",
    fields: (asRecord(record.fields as ContentValue | undefined) ?? {}) as ContentValues,
  });

  if (field.type === "Dynamic Zone") {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item, index) => {
      const record = asRecord(item as ContentValue);
      return record ? [toRow(record, `${field.key}-${index}`)] : [];
    });
  }

  const record = asRecord(value);
  return record && typeof record.component === "string"
    ? [toRow(record, field.key)]
    : [];
}

function writeBlocks(field: FieldDef, rows: BlockRow[]): ContentValue {
  if (field.type === "Dynamic Zone") {
    return rows.map<BlockInstance>((row) => ({
      id: row.id,
      component: row.component,
      fields: row.fields,
    }));
  }
  const [first] = rows;
  return first ? { component: first.component, fields: first.fields } : {};
}

export function DynamicForm({
  fields,
  onMedia,
}: {
  fields: FieldDef[];
  onMedia: (key: string) => void;
}) {
  const { setValue, watch, formState } =
    useFormContext<EntryFormValues>();
  const values = watch() as ContentValues;

  function update(name: string, value: ContentValue) {
    setValue(name, value, { shouldDirty: true });
  }

  return (
    <div className="space-y-6">
      {fields.map((field) => {
        const id = `field-${field.key}`;
        const error = formState.errors[field.key]?.message as string | undefined;
        const value = values[field.key];
        const text = formatContentValue(value);
        const help =
          field.help ||
          (field.type === "UID"
            ? "Unique, URL-friendly identifier for this entry."
            : undefined);

        return (
          <FormField
            key={field.key}
            label={field.name}
            htmlFor={id}
            required={field.required}
            help={help}
            error={error}
          >
            {field.type === "Textarea" || field.type === "JSON" ? (
              <TextAreaField
                id={id}
                aria-invalid={!!error}
                rows={field.type === "JSON" ? 7 : 3}
                placeholder={`Enter ${field.name.toLowerCase()}...`}
                value={text}
                onChange={(event) => update(field.key, event.target.value)}
              />
            ) : field.type === "Rich Text" ? (
              <div className="overflow-hidden rounded-lg border border-line">
                <div className="flex gap-1 border-b border-line bg-canvas px-2 py-1">
                  {richTextActions.map((action, index) => (
                    <button
                      key={action.label}
                      type="button"
                      aria-label={action.label}
                      className={`min-h-10 min-w-10 rounded text-sm hover:bg-elevated ${index === 0 ? "font-bold" : ""} ${index === 1 ? "italic" : ""}`}
                      onClick={() => update(field.key, `${text}${action.token}`)}
                    >
                      {action.glyph}
                    </button>
                  ))}
                </div>
                <textarea
                  id={id}
                  rows={8}
                  aria-label={field.name}
                  placeholder="Start writing your content..."
                  className="w-full resize-y bg-surface p-4 text-sm leading-7"
                  value={text}
                  onChange={(event) => update(field.key, event.target.value)}
                />
              </div>
            ) : field.type.includes("Media") ? (
              <button
                type="button"
                onClick={() => onMedia(field.key)}
                className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line bg-canvas text-sm text-subtle"
              >
                <Icon name="image" size={25} />
                <span className="font-medium text-brand">
                  {text || "Select an asset"}
                </span>
                <span className="text-xs">Browse your media library</span>
              </button>
            ) : field.type === "Relation" ? (
              <div className="flex gap-2">
                <SelectField
                  id={id}
                  aria-label={field.name}
                  value={Array.isArray(value) ? formatContentValue(value[0]) : text}
                  onChange={(event) => {
                    const label = event.target.value;
                    if (!label) {
                      update(field.key, field.cardinality === "many" ? [] : null);
                      return;
                    }
                    const ref = { id: null, label, type: field.target };
                    update(
                      field.key,
                      field.cardinality === "many" ? [ref] : ref,
                    );
                  }}
                >
                  <option value="">Search and select a related entry...</option>
                  {["Alex Morgan", "Jamie Lee", "Taylor Smith", "Editorial Team"].map(
                    (option) => (
                      <option key={option}>{option}</option>
                    ),
                  )}
                </SelectField>
                {!isEmptyContentValue(value) && (
                  <button
                    type="button"
                    aria-label="Clear relation"
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                    onClick={() =>
                      update(field.key, field.cardinality === "many" ? [] : null)
                    }
                  >
                    <Icon name="x" size={17} />
                  </button>
                )}
              </div>
            ) : field.type === "Boolean" ? (
              <label className="flex min-h-11 items-center gap-3 text-sm font-normal">
                <input
                  id={id}
                  type="checkbox"
                  aria-label={field.name}
                  className="size-5 accent-violet-600"
                  checked={value === true}
                  onChange={(event) => update(field.key, event.target.checked)}
                />
                {value === true ? "Enabled" : "Disabled"}
              </label>
            ) : field.type === "Checkbox" ? (
              field.options?.length ? (
                <div className="flex flex-wrap gap-4">
                  {field.options.map((option) => {
                    const selected =
                      Array.isArray(value) &&
                      (value as ContentValue[]).some((item) => item === option);
                    return (
                      <label
                        key={option}
                        className="flex min-h-11 items-center gap-2 text-sm font-normal"
                      >
                        <input
                          type="checkbox"
                          aria-label={option}
                          className="size-5 accent-violet-600"
                          checked={selected}
                          onChange={(event) => {
                            const current = Array.isArray(value)
                              ? value.filter(
                                  (item): item is string => typeof item === "string",
                                )
                              : [];
                            update(
                              field.key,
                              event.target.checked
                                ? [...current, option]
                                : current.filter((item) => item !== option),
                            );
                          }}
                        />
                        {option}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <label className="flex min-h-11 items-center gap-3 text-sm font-normal">
                  <input
                    id={id}
                    type="checkbox"
                    aria-label={field.name}
                    className="size-5 accent-violet-600"
                    checked={Array.isArray(value) ? value.length > 0 : value === true}
                    onChange={(event) =>
                      update(field.key, event.target.checked ? ["Enabled"] : [])
                    }
                  />
                  {Array.isArray(value) && value.length > 0 ? "Enabled" : "Disabled"}
                </label>
              )
            ) : field.type === "Select" || field.type === "Radio" ? (
              <SelectField
                id={id}
                aria-label={field.name}
                value={text}
                onChange={(event) => update(field.key, event.target.value)}
              >
                <option value="">Select an option</option>
                {(field.options?.length ? field.options : fallbackSelectOptions).map(
                  (option) => (
                    <option key={option}>{option}</option>
                  ),
                )}
              </SelectField>
            ) : field.type === "Component" || field.type === "Dynamic Zone" ? (
              <div className="space-y-3 rounded-lg border border-line p-4">
                {blocksFor(field, value).map((row, index) => (
                  <div key={row.id} className="rounded border border-line p-3">
                    <div className="mb-3 flex items-center justify-between text-sm">
                      <span>{componentName(row.component)}</span>
                      <button
                        type="button"
                        aria-label="Remove block"
                        onClick={() =>
                          update(
                            field.key,
                            writeBlocks(
                              field,
                              blocksFor(field, value).filter(
                                (_, position) => position !== index,
                              ),
                            ),
                          )
                        }
                      >
                        <Icon name="x" size={16} />
                      </button>
                    </div>
                    <TextField
                      aria-label={`${row.component} heading`}
                      placeholder="Heading"
                      value={formatContentValue(row.fields.heading)}
                      onChange={(event) =>
                        update(
                          field.key,
                          writeBlocks(
                            field,
                            blocksFor(field, value).map((item, position) =>
                              position === index
                                ? {
                                    ...item,
                                    fields: {
                                      ...item.fields,
                                      heading: event.target.value,
                                    },
                                  }
                                : item,
                            ),
                          ),
                        )
                      }
                    />
                  </div>
                ))}
                <SelectField
                  aria-label="Add component"
                  value=""
                  onChange={(event) => {
                    const component = event.target.value;
                    if (!component) return;
                    const nextRow = {
                      id: createBlockId(),
                      component,
                      fields: { heading: "" },
                    };
                    update(
                      field.key,
                      writeBlocks(
                        field,
                        field.type === "Component"
                          ? [nextRow]
                          : [...blocksFor(field, value), nextRow],
                      ),
                    );
                  }}
                >
                  <option value="">+ Add a reusable block</option>
                  {blockLibrary.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            ) : field.type === "Multi-select" ? (
              <TextField
                id={id}
                aria-label={field.name}
                aria-invalid={!!error}
                placeholder="Add values, separated by commas"
                value={
                  Array.isArray(value)
                    ? value.map((item) => formatContentValue(item as ContentValue)).join(", ")
                    : text
                }
                onChange={(event) =>
                  update(field.key, splitListValue(event.target.value))
                }
              />
            ) : field.type === "Number" || field.type === "Decimal" ? (
              <TextField
                id={id}
                aria-label={field.name}
                aria-invalid={!!error}
                type={inputTypeFor(field.type)}
                step={field.type === "Decimal" ? "0.01" : undefined}
                placeholder={`Enter ${field.name.toLowerCase()}...`}
                value={typeof value === "number" ? String(value) : ""}
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  if (raw === "") {
                    update(field.key, null);
                    return;
                  }
                  const parsed = Number(raw);
                  if (Number.isFinite(parsed)) update(field.key, parsed);
                }}
              />
            ) : (
              <TextField
                id={id}
                aria-label={field.name}
                aria-invalid={!!error}
                type={inputTypeFor(field.type)}
                placeholder={`Enter ${field.name.toLowerCase()}...`}
                value={text}
                onChange={(event) => update(field.key, event.target.value)}
              />
            )}
          </FormField>
        );
      })}
    </div>
  );
}
