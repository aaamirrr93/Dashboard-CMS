"use client";

import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { EmptyState } from "@/components/shared/empty-state";
import {
  CheckboxField,
  FormField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DynamicForm } from "@/features/content/dynamic-form";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { componentSchemas, fieldTypes } from "@/lib/seed-data";
import {
  contentTypeSchema,
  fieldDefinitionSchema,
} from "@/schemas/forms";
import { type EntryFormValues } from "@/schemas/content";
import {
  createId,
  fieldKeyFromLabel,
  isFieldType,
  uniqueFieldKey,
} from "@/lib/content/values";
import { formatDate } from "@/lib/format";
import type { FieldDef, Schema, SchemaKind } from "@/types/content";
import { cn } from "@/lib/utils";

type ModelValues = z.infer<typeof contentTypeSchema>;
type FieldValues = z.infer<typeof fieldDefinitionSchema>;

const tabs = ["Fields", "Settings", "Preview", "Version history"];

export function ModelingView({ componentMode }: { componentMode: boolean }) {
  const { schemas, setSchemas, entries, notify } = useWorkspace();
  const [components, setComponents] = useState<Schema[]>(componentSchemas);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All types");
  const [tab, setTab] = useState("Fields");
  const [dialog, setDialog] = useState("");
  const [kind, setKind] = useState<SchemaKind>("Collection Type");
  const [field, setField] = useState<FieldDef>({
    key: "",
    name: "",
    type: "Text",
  });
  const [fieldIndex, setFieldIndex] = useState(-1);
  const [fieldSearch, setFieldSearch] = useState("");
  const [drag, setDrag] = useState(-1);
  const [dirty, setDirty] = useState(false);
  const [changes, setChanges] = useState({ fields: false, metadata: false });
  const [options, setOptions] = useState({
    required: false,
    localized: false,
  });

  const list = componentMode ? components : schemas;
  const setList = componentMode ? setComponents : setSchemas;
  const schema = list.find((item) => item.api === selected);
  const count = (target: Schema) =>
    entries.filter((entry) => entry.type === target.id).length;

  const previewForm = useForm<EntryFormValues>({
    defaultValues: {},
  });

  const createForm = useForm<ModelValues>({
    resolver: zodResolver(contentTypeSchema),
    defaultValues: { name: "", api: "", description: "" },
  });

  const fieldForm = useForm<FieldValues>({
    resolver: zodResolver(fieldDefinitionSchema),
    defaultValues: { name: "", help: "" },
  });

  /**
   * Persists a schema edit and stamps `updatedAt`. `fields` marks a change to
   * the field collection (add/edit/remove/reorder); only field-set changes
   * bump `version`, and only once the change is saved or published.
   */
  function update(next: Schema, change: "fields" | "metadata" = "metadata") {
    setList((current) =>
      current.map((item) =>
        item.api === selected
          ? { ...next, updatedAt: new Date().toISOString() }
          : item,
      ),
    );
    setDirty(true);
    setChanges((current) => ({ ...current, [change]: true }));
  }

  function resetChanges() {
    setDirty(false);
    setChanges({ fields: false, metadata: false });
  }

  function move(from: number, to: number) {
    if (!schema || to < 0 || to >= schema.fields.length || from === to) return;
    const fields = [...schema.fields];
    const [moved] = fields.splice(from, 1);
    fields.splice(to, 0, moved);
    update({ ...schema, fields }, "fields");
  }

  function openCreate() {
    setDialog("Create");
    createForm.reset({ name: "", api: "", description: "" });
  }

  function openField(target: FieldDef, index: number) {
    setField(target);
    setFieldIndex(index);
    setOptions({
      required: !!target.required,
      localized: !!target.localized,
    });
    fieldForm.reset({ name: target.name, help: target.help ?? "" });
    setDialog("Configure field");
  }

  const filtered = list.filter(
    (item) =>
      item.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter.startsWith("All") ||
        (componentMode
          ? item.api.startsWith(filter.toLowerCase())
          : item.kind === filter)),
  );

  return (
    <>
      <PageHeader
        title={
          schema
            ? schema.name
            : componentMode
              ? "Components"
              : "Content types"
        }
        eyebrow={
          schema
            ? `${componentMode ? "Components" : "Content Types"} / ${schema.name}`
            : "Content modeling"
        }
        description={
          schema
            ? `API identifier: ${schema.api} · ${schema.kind} · Schema v${schema.version}`
            : componentMode
              ? "Build once. Reuse field groups across your content and page sections."
              : "Define the structure of your content. We’ll take care of the forms."
        }
      >
        {schema ? (
          <>
            <Button
              variant="app"
              size="app"
              onClick={() => {
                setSelected("");
                resetChanges();
              }}
            >
              Back to list
            </Button>
            <Button
              variant="app"
              size="app"
              onClick={() => setTab("Preview")}
            >
              <Icon name="eye" size={16} />
              Preview form
            </Button>
            <Button
              variant="brand"
              size="app"
              onClick={() => setDialog("Publish schema")}
            >
              <Icon name="check" size={16} />
              {dirty ? "Publish changes" : "Publish schema"}
            </Button>
          </>
        ) : (
          <Button
            variant="brand"
            size="app"
            onClick={openCreate}
          >
            <Icon name="plus" size={16} />
            Create {componentMode ? "component" : "content type"}
          </Button>
        )}
      </PageHeader>

      {!schema ? (
        <>
          <div className="mb-6 flex items-center gap-3 rounded-lg border border-violet-200 bg-brand-soft px-4 py-3 text-sm text-brand dark:border-violet-500/30">
            <Icon name="layers" size={19} />
            <p>
              {componentMode
                ? "Components are reusable field groups, not standalone entries. Embed them in a content type or Dynamic Zone."
                : "Your schema is the source of truth. Every content type automatically generates an editor and an API structure."}
            </p>
          </div>

          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
              <div className="flex gap-1" role="tablist">
                {(componentMode
                  ? ["All components", "Sections", "Shared"]
                  : ["All types", "Collection Type", "Single Type"]
                ).map((label) => {
                  const active =
                    filter === label ||
                    (componentMode &&
                      filter === "All types" &&
                      label === "All components");
                  return (
                    <button
                      key={label}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={cn(
                        "min-h-10 rounded-md px-3 text-sm",
                        active
                          ? "bg-brand-soft font-medium text-brand"
                          : "text-subtle",
                      )}
                      onClick={() => setFilter(label)}
                    >
                      {label}
                      {label.startsWith("All") && (
                        <span className="ms-2 rounded bg-surface px-1.5 text-xs">
                          {list.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="w-full sm:w-64">
                <SearchField
                  value={search}
                  onChange={setSearch}
                  placeholder={`Search ${componentMode ? "components" : "content types"}...`}
                />
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow className="border-line bg-canvas hover:bg-canvas">
                  {[
                    "Name",
                    "API identifier",
                    componentMode ? "Category" : "Type",
                    "Fields",
                    componentMode ? "Used in" : "Entries",
                    "Updated",
                    "",
                  ].map((heading, index) => (
                    <TableHead
                      key={index}
                      className="px-5 py-3.5 text-start font-medium"
                    >
                      {heading}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow
                    key={item.api}
                    className="border-line hover:bg-elevated"
                  >
                    <TableCell className="px-5 py-5">
                      <button
                        type="button"
                        className="flex items-center gap-3 text-start"
                        onClick={() => {
                          setSelected(item.api);
                          setTab("Fields");
                          resetChanges();
                        }}
                      >
                        <span className="rounded-lg border border-violet-100 bg-brand-soft p-2.5 text-brand dark:border-violet-500/20">
                          <Icon name={item.icon} size={20} />
                        </span>
                        <span className="font-semibold">
                          {item.name}
                          <span className="mt-1 block text-xs font-normal text-subtle">
                            {item.description}
                          </span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="px-5 py-5">
                      <code className="rounded bg-canvas px-2 py-1 text-xs text-subtle">
                        {item.api}
                      </code>
                    </TableCell>
                    <TableCell className="px-5 text-xs text-subtle">
                      {componentMode ? item.api.split(".")[0] : item.kind}
                    </TableCell>
                    <TableCell className="px-5">{item.fields.length}</TableCell>
                    <TableCell className="px-5">
                      {componentMode ? `${item.fields.length} types` : count(item)}
                    </TableCell>
                    <TableCell className="px-5 text-xs text-subtle">
                      {formatDate(item.updatedAt)}
                    </TableCell>
                    <TableCell className="pe-3">
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => {
                          setSelected(item.api);
                          setTab("Fields");
                          resetChanges();
                        }}
                      >
                        <Icon name="chevron" size={17} />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {filtered.length === 0 && (
              <EmptyState title="No matching definitions" />
            )}

            <div className="border-t border-line px-5 py-4 text-xs text-subtle">
              {list.length}{" "}
              {componentMode ? "reusable components" : "content types"} ·
              Definitions saved in this browser
            </div>
          </Panel>
        </>
      ) : (
        <>
          {dirty && (
            <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              You have schema changes. Review compatibility before publishing.
              Existing content history will be preserved.
            </div>
          )}

          <div
            className="mb-6 flex gap-7 border-b border-line"
            role="tablist"
          >
            {tabs.map((label) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={tab === label}
                onClick={() => setTab(label)}
                className={cn(
                  "min-h-12 border-b-2 px-1 text-sm font-medium",
                  tab === label
                    ? "border-violet-600 text-brand"
                    : "border-transparent text-subtle",
                )}
              >
                {label}
                {label === "Fields" && (
                  <span className="ms-2 rounded bg-elevated px-1.5 text-xs">
                    {schema.fields.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {tab === "Fields" && (
            <div className="grid gap-6 xl:grid-cols-[1fr_290px]">
              <Panel className="p-5">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">Content structure</h2>
                    <p className="mt-1 text-xs text-subtle">
                      Drag fields to reorder or use the arrow controls.
                    </p>
                  </div>
                  <Button
                    variant="app"
                    size="app"
                    onClick={() => {
                      setFieldSearch("");
                      setDialog("Add field");
                    }}
                  >
                    <Icon name="plus" size={16} />
                    Add field
                  </Button>
                </div>

                <div className="space-y-3">
                  {schema.fields.map((item, index) => (
                    <div
                      key={`${item.key}-${index}`}
                      draggable
                      onDragStart={() => setDrag(index)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => move(drag, index)}
                      className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-3 py-3"
                    >
                      <span className="cursor-grab text-subtle">
                        <Icon name="grip" size={17} />
                      </span>
                      <span className="flex size-9 items-center justify-center rounded-md bg-brand-soft text-sm font-semibold text-brand">
                        {item.type === "Text" ? (
                          "Aa"
                        ) : item.type === "Media" ? (
                          <Icon name="image" size={16} />
                        ) : item.type === "Relation" ? (
                          "↗"
                        ) : (
                          item.type.slice(0, 2)
                        )}
                      </span>
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-start"
                        onClick={() => openField(item, index)}
                      >
                        <span className="text-sm font-medium">
                          {item.name}
                          {item.required && (
                            <span className="ms-1 text-red-600">*</span>
                          )}
                        </span>
                        <span className="mt-1 block font-mono text-xs text-subtle">
                          {item.key}
                        </span>
                      </button>
                      {item.localized && (
                        <span className="hidden items-center gap-1 text-xs text-subtle sm:flex">
                          <Icon name="globe" size={13} />
                          Localized
                        </span>
                      )}
                      <span className="min-w-20 text-xs text-subtle">
                        {item.type}
                      </span>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Move ${item.name} up`}
                        onClick={() => move(index, index - 1)}
                      >
                        <span>↑</span>
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Configure ${item.name}`}
                        onClick={() => openField(item, index)}
                      >
                        <Icon name="edit" size={15} />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFieldSearch("");
                    setDialog("Add field");
                  }}
                  className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-violet-300 text-sm font-medium text-brand"
                >
                  <Icon name="plus" size={17} />
                  Add another field
                </button>
              </Panel>

              <aside className="space-y-5">
                <div className="rounded-[10px] border border-line bg-surface p-5">
                  <span className="mb-4 inline-flex rounded-lg bg-brand-soft p-3 text-brand">
                    <Icon name="box" size={24} />
                  </span>
                  <h3 className="font-semibold">Model your content</h3>
                  <p className="mt-2 text-sm leading-6 text-subtle">
                    Fields define what your editors see. Changes here shape the
                    generated form and API response.
                  </p>
                  <div className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
                    {[
                      ["Fields", schema.fields.length],
                      ["Existing entries", count(schema)],
                      ["Schema version", `v${schema.version}`],
                    ].map(([label, value]) => (
                      <div
                        key={String(label)}
                        className="flex justify-between"
                      >
                        <span className="text-subtle">{label}</span>
                        <span>{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg bg-brand-soft p-5 text-brand">
                  <Icon name="eye" size={20} />
                  <h3 className="mt-3 text-sm font-semibold">
                    See what your editors see
                  </h3>
                  <p className="mt-2 text-xs leading-5">
                    Preview the generated form as you build your schema.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("Preview")}
                    className="mt-3 flex min-h-9 items-center gap-2 text-sm font-medium"
                  >
                    Open preview
                    <Icon name="arrow" size={15} />
                  </button>
                </div>
              </aside>
            </div>
          )}

          {tab === "Preview" && (
            <div className="mx-auto max-w-3xl rounded-[10px] border border-line bg-surface p-6">
              <div className="mb-6 border-b border-line pb-4">
                <StatusBadge status="Draft" />
                <h2 className="mt-3 text-xl font-semibold">
                  New {schema.name.replace(/s$/, "")}
                </h2>
                <p className="mt-1 text-sm text-subtle">
                  Live form generated from {schema.fields.length} configured
                  fields.
                </p>
              </div>
              <FormProvider {...previewForm}>
                <DynamicForm
                  key={`${schema.api}-${schema.fields.length}`}
                  fields={schema.fields}
                  onMedia={() =>
                    notify("Open the Content Manager to select an asset.")
                  }
                />
              </FormProvider>
            </div>
          )}

          {tab === "Settings" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                notify("Schema settings saved locally");
              }}
              className="max-w-3xl space-y-6 rounded-[10px] border border-line bg-surface p-6"
            >
              <FormField label="Display name" htmlFor="schema-name" required>
                <TextField
                  id="schema-name"
                  value={schema.name}
                  onChange={(event) => {
                    if (event.target.value === schema.name) return;
                    update({ ...schema, name: event.target.value });
                  }}
                />
              </FormField>
              <FormField
                label="API identifier"
                htmlFor="schema-api"
                help="Stable identifier. Renaming requires a controlled migration."
              >
                <TextField
                  id="schema-api"
                  readOnly
                  className="font-mono"
                  value={schema.api}
                />
              </FormField>
              <FormField label="Description" htmlFor="schema-description">
                <TextAreaField
                  id="schema-description"
                  value={schema.description}
                  onChange={(event) => {
                    if (event.target.value === schema.description) return;
                    update({ ...schema, description: event.target.value });
                  }}
                />
              </FormField>
              {[
                "Enable localization",
                "Enable draft & publish",
                "Require review before publishing",
              ].map((label) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  {label}
                  <input
                    type="checkbox"
                    aria-label={label}
                    className="size-4 accent-violet-600"
                    defaultChecked={label !== "Require review before publishing"}
                  />
                </div>
              ))}
              <Button type="submit" variant="brand" size="app">
                Save settings
              </Button>
            </form>
          )}

          {tab === "Version history" && (
            <div className="max-w-3xl rounded-[10px] border border-line bg-surface p-6">
              <h2 className="mb-5 font-semibold">Schema history</h2>
              {Array.from(
                { length: Math.min(schema.version, 3) },
                (_, index) => ({
                  version: schema.version - index,
                  label: index === 0 ? "Current schema" : "Previous version",
                }),
              ).map((item, index) => (
                <div
                  key={item.version}
                  className="flex items-center justify-between gap-3 border-t border-line py-4"
                >
                  <div>
                    <p className="text-sm font-medium">
                      v{item.version} · {item.label}
                    </p>
                    <p className="mt-1 text-xs text-subtle">
                      {index === 0
                        ? `Last updated ${formatDate(schema.updatedAt)}`
                        : "Previous definitions are not retained in this prototype"}
                    </p>
                  </div>
                  <Button
                    variant="app"
                    size="app"
                    onClick={() => {
                      notify(
                        "Historical schema selected. Existing content remains unchanged.",
                      );
                      setTab("Preview");
                    }}
                  >
                    View schema
                  </Button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <Modal
        title={
          dialog === "Create"
            ? `Create ${componentMode ? "component" : "content type"}`
            : dialog
        }
        open={dialog !== ""}
        wide={dialog === "Add field"}
        onOpenChange={() => setDialog("")}
      >
        {dialog === "Create" && (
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
              const next: Schema = {
                id: createId(),
                name: values.name,
                api: values.api,
                kind: componentMode ? "Component" : kind,
                version: 1,
                fields: [],
                description: values.description,
                icon: componentMode ? "components" : "box",
                createdAt: now,
                updatedAt: now,
              };
              setList((current) => [...current, next]);
              setSelected(values.api);
              setTab("Fields");
              setDialog("");
              notify("Definition created. Add your first field.");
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
                      event.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-"),
                    ),
                })}
              />
            </FormField>
            <FormField
              label="API identifier"
              htmlFor="new-model-api"
              required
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
        )}

        {dialog === "Add field" && (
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
                      if (!isFieldType(type)) return;
                      setField({ key: "", name: "", type });
                      setFieldIndex(-1);
                      setOptions({ required: false, localized: false });
                      fieldForm.reset({ name: "", help: "" });
                      setDialog("Configure field");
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
        )}

        {dialog === "Configure field" && (
          <form
            className="space-y-5"
            onSubmit={fieldForm.handleSubmit((values) => {
              if (!schema) return;
              const nextField: FieldDef = {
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
              const currentField =
                fieldIndex >= 0 ? schema.fields[fieldIndex] : undefined;
              if (
                currentField &&
                JSON.stringify(currentField) === JSON.stringify(nextField)
              ) {
                setDialog("");
                return;
              }
              const fields = [...schema.fields];
              if (fieldIndex >= 0) fields[fieldIndex] = nextField;
              else fields.push(nextField);
              update({ ...schema, fields }, "fields");
              setDialog("");
              notify("Field configuration saved");
            })}
          >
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
                value={
                  field.key ||
                  fieldKeyFromLabel(fieldForm.watch("name") || "")
                }
              />
            </FormField>
            <FormField
              label="Help text"
              htmlFor="field-help"
              error={fieldForm.formState.errors.help?.message}
            >
              <TextField id="field-help" {...fieldForm.register("help")} />
            </FormField>

            {field.type === "Relation" && (
              <>
                <FormField label="Target content type" htmlFor="field-target">
                  <SelectField
                    id="field-target"
                    value={field.target ?? ""}
                    onChange={(event) =>
                      setField({ ...field, target: event.target.value })
                    }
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
                  <SelectField id="field-cardinality">
                    <option>Many to one</option>
                    <option>One to one</option>
                    <option>One to many</option>
                    <option>Many to many</option>
                  </SelectField>
                </FormField>
              </>
            )}

            {field.type.includes("Media") && (
              <FormField label="Allowed media" htmlFor="field-media">
                <SelectField id="field-media">
                  <option>Images only</option>
                  <option>Images and videos</option>
                  <option>All files</option>
                </SelectField>
              </FormField>
            )}

            {["Component", "Dynamic Zone"].includes(field.type) && (
              <FormField label="Allowed components">
                <div className="space-y-2">
                  {components.map((component) => {
                    const checked =
                      field.type === "Component"
                        ? field.component === component.id
                        : field.components?.includes(component.id) === true;
                    return (
                      <label
                        className="flex gap-2 text-sm"
                        key={component.id}
                      >
                        <input
                          type={
                            field.type === "Component" ? "radio" : "checkbox"
                          }
                          name="component"
                          checked={checked}
                          onChange={(event) => {
                            if (field.type === "Component") {
                              setField({ ...field, component: component.id });
                              return;
                            }
                            const current = field.components ?? [];
                            setField({
                              ...field,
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
              {["Unique", "Searchable", "Sortable", "Filterable"].map((label) => (
                <label key={label} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label={label}
                    className="size-4 accent-violet-600"
                  />
                  {label}
                </label>
              ))}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label="Private / API hidden"
                  className="size-4 accent-violet-600"
                />
                Private / API hidden
              </label>
            </div>

            <div className="flex justify-between gap-2">
              {fieldIndex >= 0 && (
                <Button
                  type="button"
                  variant="danger"
                  size="app"
                  onClick={() => setDialog("Remove field")}
                >
                  <Icon name="trash" size={16} />
                  Remove
                </Button>
              )}
              <Button type="submit" variant="brand" size="app" className="ms-auto">
                Save field
              </Button>
            </div>
          </form>
        )}

        {(dialog === "Publish schema" || dialog === "Remove field") && (
          <div className="space-y-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              {dialog === "Remove field"
                ? "Removing this field changes the active schema. Historical content values will be retained."
                : `This schema is used by ${schema ? count(schema) : 0} entries. Review changes before publishing. Previous versions must remain readable.`}
            </div>
            <FormField label="Migration decision" htmlFor="migration-decision">
              <SelectField id="migration-decision">
                <option>Preserve historical values; apply to new drafts</option>
                <option>Defer until a migration is prepared</option>
              </SelectField>
            </FormField>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="app"
                size="app"
                onClick={() => setDialog("")}
              >
                Cancel
              </Button>
              <Button
                variant="brand"
                size="app"
                onClick={() => {
                  if (dialog === "Remove field" && schema) {
                    update(
                      {
                        ...schema,
                        version: schema.version + 1,
                        fields: schema.fields.filter(
                          (_, index) => index !== fieldIndex,
                        ),
                      },
                      "fields",
                    );
                    resetChanges();
                  } else if (schema) {
                    if (changes.fields || changes.metadata) {
                      const published: Schema = {
                        ...schema,
                        version: changes.fields
                          ? schema.version + 1
                          : schema.version,
                        updatedAt: new Date().toISOString(),
                      };
                      setList((current) =>
                        current.map((item) =>
                          item.api === selected ? published : item,
                        ),
                      );
                    }
                    resetChanges();
                  }
                  setDialog("");
                  notify(
                    dialog === "Remove field"
                      ? "Field removed from active definition"
                      : "Schema published in this local prototype",
                  );
                }}
              >
                Confirm {dialog === "Remove field" ? "removal" : "schema"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

    </>
  );
}
