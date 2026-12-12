"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  CheckboxField,
  FormField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import { fieldTypes } from "@/lib/seed-data";
import {
  contentTypeSchema,
  fieldDefinitionSchema,
} from "@/schemas/forms";
import {
  fieldKeyFromLabel,
  isFieldType,
  uniqueFieldKey,
} from "@/lib/content/values";
import {
  fieldConfigurationIssues,
  isMediaField,
  supportsOptions,
} from "@/lib/content/schema-payload";
import {
  MEDIA_KINDS,
  type FieldDef,
  type FieldType,
  type MediaKind,
  type Schema,
  type SchemaKind,
} from "@/types/content";
import { cn } from "@/lib/utils";

type ModelValues = z.infer<typeof contentTypeSchema>;
type FieldValues = z.infer<typeof fieldDefinitionSchema>;

/** Create form for a content type or reusable component. */
export function CreateModelForm({
  componentMode,
  list,
  onCreate,
}: {
  componentMode: boolean;
  list: Schema[];
  onCreate: (schema: Schema) => void;
}) {
  const [kind, setKind] = useState<SchemaKind>("Collection Type");
  const createForm = useForm<ModelValues>({
    resolver: zodResolver(contentTypeSchema),
    defaultValues: { name: "", api: "", description: "" },
  });

  return (
    <form
      className="space-y-5"
      onSubmit={createForm.handleSubmit((values) => {
        if (list.some((item) => item.api === values.api)) {
          createForm.setError("api", {
            message: "This API identifier already exists",
          });
          return;
        }
        const now = new Date().toISOString();
        onCreate({
          id: values.api,
          name: values.name,
          api: values.api,
          kind: componentMode ? "Component" : kind,
          version: 1,
          fields: [],
          description: values.description,
          icon: componentMode ? "components" : "box",
          createdAt: now,
          updatedAt: now,
        });
      })}
    >
      {!componentMode && (
        <div className="grid grid-cols-2 gap-3">
          {(["Collection Type", "Single Type"] as SchemaKind[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => setKind(option)}
              className={cn(
                "rounded-lg border p-4 text-start",
                kind === option
                  ? "border-violet-500 bg-brand-soft"
                  : "border-line",
              )}
            >
              <Icon name={option === "Single Type" ? "file" : "layers"} />
              <span className="mt-3 block text-sm font-semibold">
                {option}
              </span>
              <span className="mt-1 block text-xs text-subtle">
                {option === "Single Type"
                  ? "One entry per locale"
                  : "Multiple content entries"}
              </span>
            </button>
          ))}
        </div>
      )}
      <FormField
        label="Display name"
        htmlFor="new-model-name"
        required
        error={createForm.formState.errors.name?.message}
      >
        <TextField
          id="new-model-name"
          autoFocus
          placeholder="e.g. Resources"
          {...createForm.register("name", {
            onChange: (event) =>
              createForm.setValue(
                "api",
                event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
              ),
          })}
        />
      </FormField>
      <FormField
        label="API identifier"
        htmlFor="new-model-api"
        required
        help="2-64 lowercase letters, numbers and dashes. The id and API identifier are the same."
        error={createForm.formState.errors.api?.message}
      >
        <TextField
          id="new-model-api"
          className="font-mono"
          {...createForm.register("api")}
        />
      </FormField>
      <FormField label="Description" htmlFor="new-model-description">
        <TextAreaField
          id="new-model-description"
          placeholder="What kind of content will this hold?"
          {...createForm.register("description")}
        />
      </FormField>
      <Button type="submit" variant="brand" size="app">
        Create {componentMode ? "component" : "content type"}
      </Button>
    </form>
  );
}

/** Field type picker shown before a new field is configured. */
export function FieldPickerForm({
  onPick,
}: {
  onPick: (type: FieldType) => void;
}) {
  const [fieldSearch, setFieldSearch] = useState("");

  return (
    <>
      <SearchField
        value={fieldSearch}
        onChange={setFieldSearch}
        placeholder="Search field types..."
      />
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fieldTypes
          .filter((type) =>
            type.toLowerCase().includes(fieldSearch.toLowerCase()),
          )
          .map((type) => (
            <button
              key={type}
              type="button"
              className="flex min-h-20 items-center gap-3 rounded-lg border border-line p-3 text-start hover:border-violet-400 hover:bg-brand-soft"
              onClick={() => {
                if (isFieldType(type)) onPick(type);
              }}
            >
              <span className="rounded bg-brand-soft p-2 text-sm font-medium text-brand">
                {type === "Text" ? (
                  "Aa"
                ) : type === "Number" ? (
                  "#"
                ) : (
                  <Icon
                    name={
                      type.includes("Media")
                        ? "image"
                        : type === "Relation"
                          ? "webhook"
                          : type === "Dynamic Zone"
                            ? "layers"
                            : "file"
                    }
                    size={19}
                  />
                )}
              </span>
              <span className="text-sm font-medium">{type}</span>
            </button>
          ))}
      </div>
    </>
  );
}

/** Add, remove and reorder the options of an option field. */
function OptionsEditor({
  options,
  onChange,
}: {
  options: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  function add() {
    const value = draft.trim();
    if (!value) return;
    onChange([...options, value]);
    setDraft("");
  }

  function move(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <TextField
          id="field-option-draft"
          value={draft}
          placeholder="e.g. Design"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="app" size="app" onClick={add}>
          <Icon name="plus" size={16} />
          Add
        </Button>
      </div>
      {options.length === 0 ? (
        <p className="text-xs text-subtle">At least one option is required.</p>
      ) : (
        <ol className="space-y-1">
          {options.map((option, index) => (
            <li
              key={`${option}-${index}`}
              className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm"
            >
              <span className="flex-1 break-all">{option}</span>
              <button
                type="button"
                className="text-xs text-subtle hover:text-ink disabled:opacity-40"
                aria-label={`Move ${option} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                Up
              </button>
              <button
                type="button"
                className="text-xs text-subtle hover:text-ink disabled:opacity-40"
                aria-label={`Move ${option} down`}
                disabled={index === options.length - 1}
                onClick={() => move(index, 1)}
              >
                Down
              </button>
              <button
                type="button"
                className="text-xs text-subtle hover:text-danger disabled:opacity-40"
                aria-label={`Remove ${option}`}
                onClick={() =>
                  onChange(options.filter((_, position) => position !== index))
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Configure (or create) one field in the active schema. */
export function FieldConfigForm({
  initialField,
  fieldIndex,
  schema,
  schemas,
  components,
  onSave,
  onRequestRemove,
}: {
  initialField: FieldDef;
  fieldIndex: number;
  schema: Schema;
  schemas: Schema[];
  components: Schema[];
  onSave: (field: FieldDef) => void;
  onRequestRemove: () => void;
}) {
  const [field, setField] = useState<FieldDef>(initialField);
  const [options, setOptions] = useState({
    required: !!initialField.required,
    localized: !!initialField.localized,
  });
  const fieldForm = useForm<FieldValues>({
    resolver: zodResolver(fieldDefinitionSchema),
    defaultValues: { name: initialField.name, help: initialField.help ?? "" },
  });
  const fieldName = useWatch({ control: fieldForm.control, name: "name" });
  const issues = fieldConfigurationIssues(field);
  const canSave = issues.length === 0;

  function update(patch: Partial<FieldDef>) {
    setField((current) => ({ ...current, ...patch }));
  }

  function save(values: FieldValues) {
    if (!canSave) return;
    const next: FieldDef = {
      ...field,
      key:
        fieldIndex >= 0 && field.key
          ? field.key
          : uniqueFieldKey(schema.fields, values.name),
      name: values.name,
      type: field.type,
      help: values.help || undefined,
      required: options.required,
      localized: options.localized,
    };
    // Keep only the configuration the backend accepts for this type.
    if (supportsOptions(next.type)) {
      next.options = (field.options ?? [])
        .map((option) => option.trim())
        .filter((option) => option.length > 0);
    } else {
      delete next.options;
    }
    if (next.type !== "Relation") {
      delete next.target;
      delete next.cardinality;
    } else if (next.cardinality !== "many") {
      next.cardinality = "one";
    }
    if (next.type !== "Component") delete next.component;
    if (next.type !== "Dynamic Zone") delete next.components;
    if (!isMediaField(next.type)) {
      delete next.mediaTypes;
      delete next.multiple;
    }
    onSave(next);
  }

  const mediaTypes = field.mediaTypes ?? [];

  return (
    <form className="space-y-5" onSubmit={fieldForm.handleSubmit(save)}>
      <span className="rounded-md bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand">
        {field.type}
      </span>
      <FormField
        label="Display name"
        htmlFor="field-name"
        required
        error={fieldForm.formState.errors.name?.message}
      >
        <TextField
          id="field-name"
          placeholder="e.g. Introduction"
          {...fieldForm.register("name")}
        />
      </FormField>
      <FormField label="Internal name" htmlFor="field-internal">
        <TextField
          id="field-internal"
          readOnly
          className="font-mono"
          value={field.key || fieldKeyFromLabel(fieldName || "")}
        />
      </FormField>
      <FormField
        label="Help text"
        htmlFor="field-help"
        error={fieldForm.formState.errors.help?.message}
      >
        <TextField id="field-help" {...fieldForm.register("help")} />
      </FormField>

      {supportsOptions(field.type) && (
        <FormField label="Options" htmlFor="field-option-draft" required>
          <OptionsEditor
            options={field.options ?? []}
            onChange={(next) => update({ options: next })}
          />
        </FormField>
      )}

      {field.type === "Relation" && (
        <>
          <FormField label="Target content type" htmlFor="field-target" required>
            <SelectField
              id="field-target"
              value={field.target ?? ""}
              onChange={(event) => update({ target: event.target.value })}
            >
              <option value="">Select a content type</option>
              {schemas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </SelectField>
          </FormField>
          <FormField label="Relation cardinality" htmlFor="field-cardinality">
            <SelectField
              id="field-cardinality"
              value={field.cardinality ?? "one"}
              onChange={(event) =>
                update({
                  cardinality: event.target.value === "many" ? "many" : "one",
                })
              }
            >
              <option value="one">One entry</option>
              <option value="many">Many entries</option>
            </SelectField>
          </FormField>
        </>
      )}

      {isMediaField(field.type) && (
        <>
          <FormField label="Allowed media" htmlFor="field-media">
            <div className="space-y-2">
              {MEDIA_KINDS.map((kind) => {
                const checked = mediaTypes.includes(kind);
                return (
                  <label key={kind} className="flex gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-violet-600"
                      checked={checked}
                      onChange={() =>
                        update({
                          mediaTypes: checked
                            ? mediaTypes.filter((item) => item !== kind)
                            : ([...mediaTypes, kind] as MediaKind[]),
                        })
                      }
                    />
                    {kind}
                  </label>
                );
              })}
            </div>
          </FormField>
          {field.type === "Media" && (
            <CheckboxField
              label="Allow more than one file"
              checked={!!field.multiple}
              onChange={(multiple) => update({ multiple })}
            />
          )}
        </>
      )}

      {(field.type === "Component" || field.type === "Dynamic Zone") && (
        <FormField
          label={
            field.type === "Component" ? "Component" : "Allowed components"
          }
          required
        >
          <div className="space-y-2">
            {components.map((component) => {
              const checked =
                field.type === "Component"
                  ? field.component === component.id
                  : field.components?.includes(component.id) === true;
              return (
                <label className="flex gap-2 text-sm" key={component.id}>
                  <input
                    type={field.type === "Component" ? "radio" : "checkbox"}
                    name="component"
                    checked={checked}
                    onChange={(event) => {
                      if (field.type === "Component") {
                        update({ component: component.id });
                        return;
                      }
                      const current = field.components ?? [];
                      update({
                        components: event.target.checked
                          ? [...current, component.id]
                          : current.filter((id) => id !== component.id),
                      });
                    }}
                    className="accent-violet-600"
                  />
                  {component.name}
                </label>
              );
            })}
          </div>
        </FormField>
      )}

      <div className="grid grid-cols-2 gap-4 rounded-lg border border-line p-4">
        <CheckboxField
          label="Required"
          checked={options.required}
          onChange={(required) =>
            setOptions((current) => ({ ...current, required }))
          }
        />
        <CheckboxField
          label="Localized"
          checked={options.localized}
          onChange={(localized) =>
            setOptions((current) => ({ ...current, localized }))
          }
        />
      </div>

      {issues.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}

      <div className="flex justify-between gap-2">
        {fieldIndex >= 0 && (
          <Button
            type="button"
            variant="danger"
            size="app"
            onClick={onRequestRemove}
          >
            <Icon name="trash" size={16} />
            Remove
          </Button>
        )}
        <Button
          type="submit"
          variant="brand"
          size="app"
          className="ms-auto"
          disabled={!canSave}
        >
          Save field
        </Button>
      </div>
    </form>
  );
}

/** Confirmation shared by schema publishing and field removal. */
export function SchemaPublishForm({
  mode,
  entryCount,
  onCancel,
  onConfirm,
}: {
  mode: "publish" | "remove";
  entryCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
        {mode === "remove"
          ? "Removing this field changes the active schema. Historical content values will be retained."
          : `This schema is used by ${entryCount} entries. Review changes before publishing. Previous versions must remain readable.`}
      </div>
      <FormField label="Migration decision" htmlFor="migration-decision">
        <SelectField id="migration-decision">
          <option>Preserve historical values; apply to new drafts</option>
          <option>Defer until a migration is prepared</option>
        </SelectField>
      </FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="app" size="app" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="brand" size="app" onClick={onConfirm}>
          Confirm {mode === "remove" ? "removal" : "schema"}
        </Button>
      </div>
    </div>
  );
}
