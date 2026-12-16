"use client";

import { Fragment, type ReactNode } from "react";
import { useFormContext } from "react-hook-form";
import {
  FormField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { useWorkspace } from "@/features/workspace/workspace-provider";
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

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Reads the message of a react-hook-form error node, if it has one. */
function errorMessage(node: unknown): string | undefined {
  const record = asRecord(node);
  return record && typeof record.message === "string"
    ? record.message
    : undefined;
}

function childNode(node: unknown, key: string | number): unknown {
  const record = asRecord(node);
  return record ? record[key] : undefined;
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
  const { mode, schemas, entries } = useWorkspace();
  const values = watch() as ContentValues;
  const components =
    mode === "http"
      ? schemas.filter((item) => item.kind === "Component")
      : componentSchemas;

  function update(path: string, value: ContentValue) {
    setValue(path, value, { shouldDirty: true });
  }

  function renderField(
    field: FieldDef,
    prefix: string,
    scopeValues: ContentValues,
    scopeErrors: unknown,
  ): ReactNode {
    const path = prefix ? `${prefix}.${field.key}` : field.key;
    const id = `field-${path.replace(/\./g, "-")}`;
    const value = scopeValues[field.key];
    const text = formatContentValue(value);
    const error = errorMessage(childNode(scopeErrors, field.key));
    const fieldErrors = childNode(scopeErrors, field.key);
    const help =
      field.help ||
      (field.type === "UID"
        ? "Unique, URL-friendly identifier for this entry."
        : undefined);

    let control: ReactNode;
    if (field.type === "Textarea" || field.type === "JSON") {
      control = (
        <TextAreaField
          id={id}
          aria-invalid={!!error}
          rows={field.type === "JSON" ? 7 : 3}
          placeholder={`Enter ${field.name.toLowerCase()}...`}
          value={text}
          onChange={(event) => update(path, event.target.value)}
        />
      );
    } else if (field.type === "Rich Text") {
      control = (
        <div className="overflow-hidden rounded-lg border border-line">
          <div className="flex gap-1 border-b border-line bg-canvas px-2 py-1">
            {richTextActions.map((action, index) => (
              <button
                key={action.label}
                type="button"
                aria-label={action.label}
                className={`min-h-10 min-w-10 rounded text-sm hover:bg-elevated ${index === 0 ? "font-bold" : ""} ${index === 1 ? "italic" : ""}`}
                onClick={() => update(path, `${text}${action.token}`)}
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
            onChange={(event) => update(path, event.target.value)}
          />
        </div>
      );
    } else if (field.type.includes("Media")) {
      control = (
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
      );
    } else if (field.type === "Relation") {
      const many = field.cardinality === "many";
      const options = entries.filter((entry) => entry.type === field.target);
      const selectedIds = Array.isArray(value)
        ? value
            .map((item) => (asRecord(item)?.id as string | undefined) ?? "")
            .filter(Boolean)
        : [];
      const selectedRef = asRecord(value);
      const singleId = selectedRef?.id ? String(selectedRef.id) : "";
      const refFor = (entryId: string) => {
        const entry = options.find((item) => item.id === entryId);
        return {
          id: entryId,
          label: entry?.title ?? entryId,
          type: field.target ?? "",
        };
      };
      if (many) {
        control = (
          <div className="space-y-2 rounded-lg border border-line p-3">
            {options.length === 0 && (
              <p className="text-xs text-subtle">No related entries yet.</p>
            )}
            {options.map((entry) => (
              <label
                key={entry.id}
                className="flex min-h-9 items-center gap-2 text-sm font-normal"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-violet-600"
                  checked={selectedIds.includes(entry.id)}
                  onChange={(event) => {
                    const current = Array.isArray(value) ? value : [];
                    update(
                      path,
                      event.target.checked
                        ? [
                            ...current.filter(
                              (item) => asRecord(item)?.id !== entry.id,
                            ),
                            refFor(entry.id),
                          ]
                        : current.filter(
                            (item) => asRecord(item)?.id !== entry.id,
                          ),
                    );
                  }}
                />
                {entry.title}
              </label>
            ))}
          </div>
        );
      } else {
        control = (
          <div className="flex gap-2">
            <SelectField
              id={id}
              aria-label={field.name}
              value={singleId}
              onChange={(event) => {
                const entryId = event.target.value;
                update(path, entryId ? refFor(entryId) : null);
              }}
            >
              <option value="">Search and select a related entry...</option>
              {singleId &&
                !options.some((entry) => entry.id === singleId) && (
                  <option value={singleId}>
                    {String(selectedRef?.label ?? singleId)}
                  </option>
                )}
              {options.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </SelectField>
            {!isEmptyContentValue(value) && (
              <button
                type="button"
                aria-label="Clear relation"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                onClick={() => update(path, null)}
              >
                <Icon name="x" size={17} />
              </button>
            )}
          </div>
        );
      }
    } else if (field.type === "Boolean") {
      control = (
        <label className="flex min-h-11 items-center gap-3 text-sm font-normal">
          <input
            id={id}
            type="checkbox"
            aria-label={field.name}
            className="size-5 accent-violet-600"
            checked={value === true}
            onChange={(event) => update(path, event.target.checked)}
          />
          {value === true ? "Enabled" : "Disabled"}
        </label>
      );
    } else if (field.type === "Checkbox") {
      control = field.options?.length ? (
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
                      path,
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
              update(path, event.target.checked ? ["Enabled"] : [])
            }
          />
          {Array.isArray(value) && value.length > 0 ? "Enabled" : "Disabled"}
        </label>
      );
    } else if (field.type === "Select" || field.type === "Radio") {
      control = (
        <SelectField
          id={id}
          aria-label={field.name}
          value={text}
          onChange={(event) => update(path, event.target.value)}
        >
          <option value="">Select an option</option>
          {(field.options?.length ? field.options : fallbackSelectOptions).map(
            (option) => (
              <option key={option}>{option}</option>
            ),
          )}
        </SelectField>
      );
    } else if (field.type === "Component") {
      const componentSchema = field.component
        ? components.find((item) => item.id === field.component)
        : undefined;
      const componentValue = (asRecord(value) ?? {}) as ContentValues;
      control = (
        <div className="space-y-4 rounded-lg border border-line p-4">
          {componentSchema ? (
            componentSchema.fields.map((subField) => (
              <Fragment key={subField.key}>
                {renderField(subField, path, componentValue, fieldErrors)}
              </Fragment>
            ))
          ) : (
            <p className="text-xs text-subtle">
              {field.component
                ? `Component "${field.component}" is not available.`
                : "No component is configured for this field."}
            </p>
          )}
        </div>
      );
    } else if (field.type === "Dynamic Zone") {
      const allowed = field.components ?? [];
      const blocks: BlockInstance[] = Array.isArray(value)
        ? (value as unknown[])
            .map((item) => asRecord(item))
            .filter((item): item is Record<string, unknown> => !!item)
            .map((item, index) => ({
              id:
                typeof item.id === "string" && item.id
                  ? item.id
                  : `${field.key}-${index}`,
              component:
                typeof item.component === "string" ? item.component : "",
              fields: (asRecord(item.fields) ?? {}) as ContentValues,
            }))
        : [];
      control = (
        <div className="space-y-3 rounded-lg border border-line p-4">
          {blocks.map((block, index) => {
            const componentSchema = components.find(
              (item) => item.id === block.component,
            );
            const blockErrors = childNode(
              childNode(fieldErrors, String(index)),
              "fields",
            );
            return (
              <div key={block.id} className="rounded border border-line p-3">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span>{componentSchema?.name ?? block.component}</span>
                  <button
                    type="button"
                    aria-label="Remove block"
                    onClick={() =>
                      update(
                        path,
                        blocks.filter((_, position) => position !== index),
                      )
                    }
                  >
                    <Icon name="x" size={16} />
                  </button>
                </div>
                {componentSchema ? (
                  <div className="space-y-4">
                    {componentSchema.fields.map((subField) => (
                      <Fragment key={subField.key}>
                        {renderField(
                          subField,
                          `${path}.${index}.fields`,
                          block.fields,
                          blockErrors,
                        )}
                      </Fragment>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-subtle">
                    Component &quot;{block.component}&quot; is not available.
                  </p>
                )}
              </div>
            );
          })}
          <SelectField
            aria-label="Add component"
            value=""
            onChange={(event) => {
              const component = event.target.value;
              if (!component) return;
              const nextBlock: BlockInstance = {
                id: createBlockId(),
                component,
                fields: {},
              };
              update(path, [...blocks, nextBlock]);
            }}
          >
            <option value="">+ Add a reusable block</option>
            {allowed.map((componentId) => {
              const componentSchema = components.find(
                (item) => item.id === componentId,
              );
              return (
                <option key={componentId} value={componentId}>
                  {componentSchema?.name ?? componentId}
                </option>
              );
            })}
          </SelectField>
        </div>
      );
    } else if (field.type === "Multi-select") {
      control = (
        <TextField
          id={id}
          aria-label={field.name}
          aria-invalid={!!error}
          placeholder="Add values, separated by commas"
          value={
            Array.isArray(value)
              ? value
                  .map((item) => formatContentValue(item as ContentValue))
                  .join(", ")
              : text
          }
          onChange={(event) =>
            update(path, splitListValue(event.target.value))
          }
        />
      );
    } else if (field.type === "Number" || field.type === "Decimal") {
      control = (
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
              update(path, null);
              return;
            }
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) update(path, parsed);
          }}
        />
      );
    } else {
      control = (
        <TextField
          id={id}
          aria-label={field.name}
          aria-invalid={!!error}
          type={inputTypeFor(field.type)}
          placeholder={`Enter ${field.name.toLowerCase()}...`}
          value={text}
          onChange={(event) => update(path, event.target.value)}
        />
      );
    }

    return (
      <FormField
        key={path}
        label={field.name}
        htmlFor={id}
        required={field.required}
        help={help}
        error={error}
      >
        {control}
      </FormField>
    );
  }

  return (
    <div className="space-y-6">
      {fields.map((field) =>
        renderField(field, "", values, formState.errors),
      )}
    </div>
  );
}
