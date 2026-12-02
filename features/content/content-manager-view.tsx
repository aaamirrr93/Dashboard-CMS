"use client";

import { useMemo, useRef, useState } from "react";
import { FormProvider, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Avatar } from "@/components/shared/avatar";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FormField, SelectField } from "@/components/shared/form-field";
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
import { MediaPicker } from "@/features/media/media-library";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import {
  buildContentDefaults,
  buildContentSchema,
  type EntryFormValues,
} from "@/schemas/content";
import {
  createId,
  formatContentValue,
  isEmptyContentValue,
  isInternalKey,
} from "@/lib/content/values";
import { deriveEntryTitle } from "@/lib/content/title";
import { hasPermission } from "@/lib/permissions";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type {
  ContentValues,
  Entry,
  EntryStatus,
  Schema,
} from "@/types/content";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 5;

/**
 * Form defaults for a content type: the schema's defaults, overlaid with the
 * entry's existing values. Internal `__` keys ride along so a save can merge
 * over them and never lose preserved legacy values.
 */
function defaultsFor(schema: Schema, data: ContentValues = {}): ContentValues {
  return { ...buildContentDefaults(schema), ...data };
}

/**
 * `useForm` keeps the resolver it was given at mount, so the editor's resolver
 * is rebuilt from the schema it is handed on every validation.
 */
function createEntryResolver(schema: Schema): Resolver<EntryFormValues> {
  return zodResolver(
    buildContentSchema(schema) as unknown as Parameters<typeof zodResolver>[0],
  ) as Resolver<EntryFormValues>;
}

const statusConfirm: Record<string, { status: EntryStatus; label: string }> = {
  "Publish content": { status: "Published", label: "Publish" },
  "Submit for review": { status: "In Review", label: "Submit for review" },
  "Schedule publication": { status: "Scheduled", label: "Schedule" },
  Unpublish: { status: "Draft", label: "Unpublish" },
  "Archive entry": { status: "Archived", label: "Archive" },
};

export function ContentManagerView() {
  const { schemas, entries, setEntries, config, notify, role, roleDefinition } =
    useWorkspace();
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [author, setAuthor] = useState("All authors");
  const [locale, setLocale] = useState("All locales");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [editor, setEditor] = useState<Entry | null>(null);
  const [editorLocale, setEditorLocale] = useState("en");
  const [dialog, setDialog] = useState("");
  const [mediaField, setMediaField] = useState("");
  const [version, setVersion] = useState(3);
  const [snapshots, setSnapshots] = useState<
    Record<string, ContentValues[]>
  >({});
  const [more, setMore] = useState(false);
  const now = useNow();

  const schema = schemas.find((item) => item.id === type) || schemas[0];
  const editorSchema =
    schemas.find((item) => item.id === editor?.type) || schema;
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
  const localeLabel = (code: string) =>
    config.locales.find((item) => item.code === code)?.label ?? code;
  const directionFor = (code: string) =>
    config.locales.find((item) => item.code === code)?.direction ?? "ltr";
  const enabledLocales = config.locales.filter((item) => item.enabled);
  const editorLocales = enabledLocales.some(
    (item) => item.code === editorLocale,
  )
    ? enabledLocales
    : [
        ...enabledLocales,
        ...config.locales.filter((item) => item.code === editorLocale),
      ];
  const editorDirection = directionFor(editorLocale);
  const canPublish = hasPermission(roleDefinition, "content", "publish");

  // The resolver must follow the entry being edited, not the schema that was
  // active when the form was created; `open()` points it at the entry's type.
  const editorSchemaRef = useRef(editorSchema);
  const entryResolver = useMemo<Resolver<EntryFormValues>>(
    () => (values, context, options) =>
      createEntryResolver(editorSchemaRef.current)(values, context, options),
    [],
  );

  const form = useForm<EntryFormValues>({
    resolver: entryResolver,
    defaultValues: {},
    mode: "onSubmit",
  });
  const values = form.watch() as ContentValues;

  const filtered = entries
    .filter(
      (entry) =>
        entry.type === schema?.id &&
        entry.title.toLowerCase().includes(search.toLowerCase()) &&
        (status === "All statuses" || status === entry.status) &&
        (author === "All authors" || author === entry.authorId) &&
        (locale === "All locales" || locale === entry.locale),
    )
    .sort((a, b) =>
      sort ? a.title.localeCompare(b.title) : b.updatedAt.localeCompare(a.updatedAt),
    );
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const missing = editorSchema.fields
    .filter((field) => field.required && isEmptyContentValue(values[field.key]))
    .map((field) => field.name);

  function open(entry?: Entry) {
    const now = new Date().toISOString();
    const next: Entry =
      entry ??
      ({
        id: createId(),
        type: editorSchema.id,
        title: `Untitled ${editorSchema.name.replace(/s$/, "")}`,
        status: "Draft",
        authorId:
          config.users.find((user) => user.roleId === role)?.id ??
          config.users[0]?.id ??
          "",
        locale:
          config.settings.defaultLocale || enabledLocales[0]?.code || "en",
        createdAt: now,
        updatedAt: now,
        data: {},
      } satisfies Entry);
    const nextSchema = schemas.find((item) => item.id === next.type) || schema;
    editorSchemaRef.current = nextSchema;
    setEditor(next);
    setEditorLocale(next.locale);
    form.reset(defaultsFor(nextSchema, next.data));
  }

  async function save(nextStatus: EntryStatus = "Draft") {
    if (!editor) return false;
    const valid = await form.trigger();
    if (!valid) return false;
    const nextValues = form.getValues() as ContentValues;
    const slugKey = editorSchema.fields.find((field) => field.type === "UID")?.key;
    const slug = slugKey ? formatContentValue(nextValues[slugKey]) : "";
    const translation = slug
      ? entries.find(
          (entry) =>
            entry.type === editor.type &&
            entry.locale === editorLocale &&
            slugKey !== undefined &&
            formatContentValue(entry.data[slugKey]) === slug,
        )
      : undefined;
    const id =
      editorLocale === editor.locale ? editor.id : (translation?.id ?? createId());
    const data: ContentValues = { ...editor.data, ...nextValues };
    const next: Entry = {
      ...editor,
      id,
      data,
      title: deriveEntryTitle(editorSchema, data, editor.title),
      status: nextStatus,
      locale: editorLocale,
      updatedAt: new Date().toISOString(),
    };
    setSnapshots((current) => ({
      ...current,
      [editor.id]: [...(current[editor.id] || [editor.data]), { ...nextValues }],
    }));
    await setEntries((current) =>
      current.some((entry) => entry.id === next.id)
        ? current.map((entry) => (entry.id === next.id ? next : entry))
        : [next, ...current],
    );
    setEditor(next);
    notify(
      `${nextStatus === "Published" ? "Published" : nextStatus === "In Review" ? "Submitted for review" : `${nextStatus === "Scheduled" ? "Scheduled" : "Draft"} saved`} locally · ${next.title}`,
    );
    return true;
  }

  function changeLocale(next: string) {
    setEditorLocale(next);
    const translation = entries.find(
      (entry) =>
        entry.type === editor?.type &&
        entry.locale === next &&
        entry.id !== editor?.id,
    );
    const data =
      next === editor?.locale
        ? (editor?.data ?? {})
        : (translation?.data ?? {});
    form.reset(defaultsFor(editorSchema, data));
  }

  const activeSnapshots = snapshots[editor?.id ?? 0] || [editor?.data ?? {}];

  return (
    <>
      <PageHeader
        title={editor ? editor.title : "Content Manager"}
        eyebrow={
          editor
            ? `Content Manager / ${editorSchema.name} / ${
                entries.some((entry) => entry.id === editor.id)
                  ? "Edit entry"
                  : "New entry"
              }`
            : "Content"
        }
        description={
          editor
            ? `Generated from ${editorSchema.name} · ${editorSchema.fields.length} fields · Schema v${editorSchema.version}`
            : "Your content, organized. Create, edit, and publish in one place."
        }
      >
        {editor ? (
          <>
            <Button
              variant="app"
              size="app"
              onClick={() => {
                setEditor(null);
                form.clearErrors();
              }}
            >
              Back
            </Button>
            <Button
              variant="app"
              size="app"
              onClick={() => setDialog("Content preview")}
            >
              <Icon name="eye" size={16} />
              Preview
            </Button>
            <Button
              variant="app"
              size="app"
              onClick={() => save("Draft")}
            >
              Save draft
            </Button>
            <Button
              variant="brand"
              size="app"
              onClick={async () => {
                if (await form.trigger()) {
                  setDialog(
                    canPublish ? "Publish content" : "Submit for review",
                  );
                }
              }}
            >
              <Icon name="check" size={16} />
              {canPublish ? "Publish" : "Submit for review"}
            </Button>
          </>
        ) : (
          <Button
            variant="brand"
            size="app"
            onClick={() => open()}
          >
            <Icon name="plus" size={16} />
            Create entry
          </Button>
        )}
      </PageHeader>

      {!editor ? (
        <div className="grid gap-5 xl:grid-cols-[200px_1fr]">
          <aside className="h-fit rounded-[10px] border border-line bg-surface p-3">
            <p className="px-3 py-3 text-xs font-semibold tracking-widest text-subtle uppercase">
              Content types
            </p>
            {schemas.map((item) => (
              <button
                key={item.api}
                type="button"
                onClick={() => {
                  setType(item.id);
                  setPage(1);
                  setSelected([]);
                }}
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-start text-sm",
                  item.id === schema?.id
                    ? "bg-brand-soft font-medium text-brand"
                    : "text-subtle hover:bg-elevated",
                )}
              >
                <Icon name={item.icon} size={17} />
                <span className="flex-1">{item.name}</span>
                <span className="text-xs">
                  {entries.filter((entry) => entry.type === item.id).length}
                </span>
              </button>
            ))}
            <div className="mt-4 border-t border-line p-3 text-xs leading-5 text-subtle">
              These types are defined in your content model, not fixed system
              modules.
            </div>
          </aside>

          <Panel>
            <div className="flex items-center justify-between border-b border-line p-5">
              <div>
                <h2 className="text-lg font-semibold">
                  {schema.name}
                  <span className="ms-3 rounded bg-elevated px-2 py-1 text-xs text-subtle">
                    {entries.filter((entry) => entry.type === schema?.id).length}{" "}
                    entries
                  </span>
                </h2>
                <p className="mt-1 text-xs text-subtle">{schema.description}</p>
              </div>
              <code className="hidden text-xs text-subtle md:inline">
                /{schema.api}
              </code>
            </div>

            <div className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-48 flex-1">
                <SearchField
                  value={search}
                  onChange={(value) => {
                    setSearch(value);
                    setPage(1);
                  }}
                  placeholder={`Search ${schema.name.toLowerCase()}...`}
                />
              </div>
              <select
                aria-label="Status filter"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-auto rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
              >
                {["All statuses", "Published", "Draft", "In Review", "Scheduled", "Archived"].map(
                  (option) => (
                    <option key={option}>{option}</option>
                  ),
                )}
              </select>
              <select
                aria-label="Author filter"
                value={author}
                onChange={(event) => {
                  setAuthor(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-auto rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
              >
                {[
                  { id: "All authors", name: "All authors" },
                  ...config.users.map((user) => ({
                    id: user.id,
                    name: user.name,
                  })),
                ].map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Locale filter"
                value={locale}
                onChange={(event) => {
                  setLocale(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-auto rounded-[7px] border border-line bg-surface px-3 py-2.5 text-sm font-normal text-ink"
              >
                {[
                  { code: "All locales", label: "All locales" },
                  ...enabledLocales.map((item) => ({
                    code: item.code,
                    label: item.label,
                  })),
                ].map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {selected.length > 0 && (
              <div className="mx-4 mb-4 flex items-center gap-3 rounded-lg bg-brand-soft px-4 py-2 text-sm">
                <span className="flex-1">{selected.length} selected</span>
                <Button
                  variant="danger"
                  size="app"
                  onClick={() => setDialog("Archive selected entries")}
                >
                  Archive selected
                </Button>
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow className="border-line bg-canvas hover:bg-canvas">
                  <TableHead className="w-12 px-4 py-3 text-start">
                    <input
                      aria-label="Select page"
                      type="checkbox"
                      className="size-4 accent-violet-600"
                      checked={
                        paged.length > 0 &&
                        paged.every((entry) => selected.includes(entry.id))
                      }
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? paged.map((entry) => entry.id)
                            : [],
                        )
                      }
                    />
                  </TableHead>
                  <TableHead className="px-4 py-3 text-start">
                    <button
                      type="button"
                      onClick={() => setSort(!sort)}
                      className="min-h-8"
                    >
                      {schema.fields[0]?.name || "Identifier"}{" "}
                      <span className="ms-1">{sort ? "↑" : "↓"}</span>
                    </button>
                  </TableHead>
                  {["Status", "Locale", "Author", "Updated", ""].map(
                    (heading, index) => (
                      <TableHead
                        key={index}
                        className="px-4 py-3 text-start font-medium"
                      >
                        {heading}
                      </TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((entry) => (
                  <TableRow
                    key={entry.id}
                    className="border-line hover:bg-elevated"
                  >
                    <TableCell className="p-4">
                      <input
                        aria-label={`Select ${entry.title}`}
                        type="checkbox"
                        className="size-4 accent-violet-600"
                        checked={selected.includes(entry.id)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked
                              ? [...current, entry.id]
                              : current.filter((id) => id !== entry.id),
                          )
                        }
                      />
                    </TableCell>
                    <TableCell className="px-4 py-5 pe-5">
                      <button
                        type="button"
                        className="text-start font-medium hover:text-brand"
                        onClick={() => open(entry)}
                      >
                        {entry.title}
                        <span className="mt-1 block font-mono text-xs font-normal text-subtle">
                          #{String(entry.id).slice(-5).padStart(5, "0")}
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="px-4">
                      <StatusBadge status={entry.status} />
                    </TableCell>
                    <TableCell className="px-4 text-xs">
                      {localeLabel(entry.locale)}
                    </TableCell>
                    <TableCell className="px-4">
                      <span className="flex items-center gap-2">
                        <Avatar small name={userName(entry.authorId)} />
                        <span className="text-xs">{userName(entry.authorId)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-4 text-xs text-subtle">
                      {formatRelativeTime(entry.updatedAt, now)}
                    </TableCell>
                    <TableCell className="pe-3">
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        onClick={() => open(entry)}
                        aria-label={`Open ${entry.title}`}
                      >
                        <Icon name="edit" size={16} />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {!filtered.length && (
              <EmptyState
                title={
                  search
                    ? "No matching entries"
                    : `Your ${schema.name.toLowerCase()} start here`
                }
                description="Create an entry using the form generated from your schema."
              >
                <Button
                  variant="brand"
                  size="app"
                  onClick={() => open()}
                >
                  <Icon name="plus" size={16} />
                  Create entry
                </Button>
              </EmptyState>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-line p-4 text-xs text-subtle">
              <span>
                Showing {filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
                {Math.min(page * PAGE_SIZE, filtered.length)} of{" "}
                {filtered.length}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="app"
                  size="app"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="app"
                  size="app"
                  disabled={page * PAGE_SIZE >= filtered.length}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <StatusBadge status={editor.status} />
              <span className="text-xs text-subtle">
                Last saved {formatRelativeTime(editor.updatedAt, now)}
              </span>
            </div>
            <div className="relative flex gap-2">
              <Button
                variant="app"
                size="app"
                onClick={() => setDialog("Version history")}
              >
                <Icon name="clock" size={16} />
                Version history
              </Button>
              <Button
                variant="app"
                size="icon-app"
                aria-label="More publishing actions"
                onClick={() => setMore(!more)}
              >
                <Icon name="more" size={16} />
              </Button>
              {more && (
                <div className="absolute end-0 top-12 z-10 w-52 rounded-lg border border-line bg-surface p-2 shadow-lg">
                  {[
                    "Schedule publication",
                    "Submit for review",
                    "Unpublish",
                    "Archive entry",
                  ].map((label) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setDialog(label);
                        setMore(false);
                      }}
                      className="min-h-11 w-full rounded px-3 text-start text-sm hover:bg-elevated"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {missing.length > 0 && form.formState.submitCount > 0 && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
            >
              Complete required fields: {missing.join(", ")}.
            </div>
          )}

          <div className="grid min-w-0 gap-6 xl:grid-cols-[1fr_280px]">
            <Panel className="p-6">
              <div className="mb-6 flex items-center gap-2 border-b border-line pb-4 text-xs text-subtle">
                <Icon name="box" size={15} />
                Generated from{" "}
                <strong className="font-medium text-ink">
                  {editorSchema.name}
                </strong>{" "}
                schema
                <span className="ms-auto">
                  {editorSchema.fields.length} fields
                </span>
              </div>
              <div dir={editorDirection}>
                <FormProvider {...form}>
                  <DynamicForm
                    fields={editorSchema.fields}
                    onMedia={(name) => {
                      setMediaField(name);
                      setDialog("Select media");
                    }}
                  />
                </FormProvider>
              </div>
            </Panel>

            <aside className="space-y-5">
              <div className="space-y-5 rounded-[10px] border border-line bg-surface p-5">
                <h3 className="text-sm font-semibold">Entry details</h3>
                <FormField label="Content locale" htmlFor="entry-locale">
                  <SelectField
                    id="entry-locale"
                    value={editorLocale}
                    onChange={(event) => changeLocale(event.target.value)}
                  >
                    {editorLocales.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.label} ({item.code})
                      </option>
                    ))}
                  </SelectField>
                </FormField>
                <div className="space-y-3 border-t border-line pt-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-subtle">Created by</span>
                    <span>{userName(editor.authorId)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-subtle">Created</span>
                    <span>{formatDate(editor.createdAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-subtle">Schema version</span>
                    <span>v1</span>
                  </div>
                </div>
              </div>

              <div className="rounded-[10px] border border-line bg-surface p-5">
                <h3 className="text-sm font-semibold">Translations</h3>
                <div className="mt-4 space-y-3">
                  {editorLocales.map((item) => {
                    const translation = entries.find(
                      (entry) =>
                        entry.type === editor.type &&
                        entry.locale === item.code,
                    );
                    return (
                      <button
                        key={item.code}
                        type="button"
                        className="flex min-h-9 w-full items-center justify-between text-sm"
                        onClick={() => changeLocale(item.code)}
                      >
                        <span>{item.label}</span>
                        <StatusBadge
                          status={
                            item.code === editorLocale
                              ? editor.status
                              : (translation?.status ?? "Draft")
                          }
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg bg-brand-soft p-5 text-xs leading-6 text-brand">
                <Icon name="shield" size={20} />
                <p className="mt-2">
                  Saving creates a draft. Your published version stays unchanged
                  until you publish again.
                </p>
              </div>
            </aside>
          </div>
        </>
      )}

      {dialog === "Select media" && (
        <Modal
          title="Select media"
          open
          wide
          onOpenChange={() => setDialog("")}
        >
          <MediaPicker
            onSelect={(asset) => {
              const target = editorSchema.fields.find(
                (field) => field.key === mediaField,
              );
              const ref = { id: asset.id, alt: asset.alt };
              form.setValue(
                mediaField,
                target?.type === "Multiple Media" ? [ref] : ref,
                { shouldDirty: true },
              );
              setDialog("");
            }}
          />
        </Modal>
      )}

      {dialog === "Content preview" && (
        <Modal title="Content preview" open wide onOpenChange={() => setDialog("")}>
          <div className="space-y-6" dir={editorDirection}>
            <div className="rounded-lg bg-brand-soft p-3 text-sm text-brand">
              Structured content preview. Your website controls the final
              rendering.
            </div>
            {editorSchema.fields
              .filter(
                (field) =>
                  !isInternalKey(field.key) &&
                  !isEmptyContentValue(values[field.key]),
              )
              .map((field, index) => (
                <div key={field.key}>
                  <p className="mb-1 text-xs font-medium tracking-wide text-subtle uppercase">
                    {field.name}
                  </p>
                  <p
                    className={
                      index === 0
                        ? "text-2xl font-semibold"
                        : "text-sm leading-7"
                    }
                  >
                    {formatContentValue(values[field.key])}
                  </p>
                </div>
              ))}
          </div>
        </Modal>
      )}

      {dialog === "Version history" && (
        <Modal title="Version history" open onOpenChange={() => setDialog("")}>
          <div className="space-y-4">
            <p className="text-sm text-subtle">
              Restoring a snapshot creates a new draft; history is never
              overwritten.
            </p>
            {activeSnapshots.map((snapshot, index) => (
              <div
                key={index}
                className="rounded-lg border border-line p-4"
              >
                <div className="flex justify-between">
                  <strong className="text-sm">Version {index + 1}</strong>
                  <StatusBadge
                    status={
                      index === activeSnapshots.length - 1 ? "Draft" : "Published"
                    }
                  />
                </div>
                <p className="mt-2 text-xs text-subtle">
                  {userName(editor?.authorId ?? "")} ·{" "}
                  {index === activeSnapshots.length - 1
                    ? "Latest snapshot"
                    : "Previous snapshot"}
                </p>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="app"
                    size="app"
                    onClick={() => {
                      setVersion(index);
                      setDialog("Compare version");
                    }}
                  >
                    Compare
                  </Button>
                  <Button
                    variant="app"
                    size="app"
                    onClick={() => {
                      setVersion(index);
                      setDialog("Restore version");
                    }}
                  >
                    Restore
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {dialog === "Compare version" && (
        <Modal title="Compare version" open onOpenChange={() => setDialog("")}>
          <div className="space-y-4">
            <p className="text-sm">
              Version {version + 1} compared with the current draft
            </p>
            {editorSchema.fields.map((field) => (
              <div
                key={field.key}
                className="border-t border-line py-3"
              >
                <p className="mb-2 text-sm font-semibold">{field.name}</p>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <p className="rounded bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">
                    {formatContentValue(activeSnapshots[version]?.[field.key]) ||
                      "Empty"}
                  </p>
                  <p className="rounded bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
                    {formatContentValue(values[field.key]) || "Empty"}
                  </p>
                </div>
              </div>
            ))}
            <Button
              variant="app"
              size="app"
              onClick={() => setDialog("Restore version")}
            >
              Restore as new draft
            </Button>
          </div>
        </Modal>
      )}

      {dialog === "Restore version" && (
        <ConfirmDialog
          title="Restore version"
          open
          onOpenChange={() => setDialog("")}
          description="The selected snapshot will be copied into a new editable draft. Published content and history stay unchanged."
          confirmLabel="Confirm restore"
          onSubmit={() => {
            form.reset(defaultsFor(editorSchema, activeSnapshots[version]));
            if (editor) setEditor({ ...editor, status: "Draft" });
            notify(
              `Version ${version + 1} restored as a new draft. Save to retain it.`,
            );
          }}
        />
      )}

      {dialog === "Archive selected entries" && (
        <ConfirmDialog
          title="Archive selected entries"
          open
          onOpenChange={() => setDialog("")}
          description={`Archive ${selected.length} selected entries? They will remain available in the Archived filter.`}
          confirmLabel="Archive selected"
          danger
          onSubmit={async () => {
            await setEntries((current) =>
              current.map((entry) =>
                selected.includes(entry.id)
                  ? { ...entry, status: "Archived" }
                  : entry,
              ),
            );
            setSelected([]);
            notify("Selected entries archived locally");
          }}
        />
      )}

      {statusConfirm[dialog] && (
        <ConfirmDialog
          title={dialog}
          open
          onOpenChange={() => setDialog("")}
          description={
            dialog === "Publish content"
              ? "Publish this draft in the local prototype? In production, the published snapshot is what your content API delivers."
              : dialog === "Schedule publication"
                ? "Choose when this entry should go live. This preview has no background scheduler."
                : `Confirm ${dialog.toLowerCase()} for this entry. This action is simulated locally.`
          }
          confirmLabel={`Confirm ${statusConfirm[dialog].label.toLowerCase()}`}
          fields={
            dialog === "Schedule publication"
              ? [
                  {
                    name: "scheduledAt",
                    label: "Publication date and time (UTC)",
                    type: "datetime-local",
                    required: true,
                    help: "Prototype only. No background scheduler will run.",
                  },
                ]
              : undefined
          }
          onSubmit={() => {
            void save(statusConfirm[dialog].status);
          }}
        />
      )}
    </>
  );
}
