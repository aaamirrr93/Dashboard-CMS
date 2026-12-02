"use client";

import { useMemo, useState } from "react";
import {
  FormProvider,
  useForm,
  useWatch,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField, SelectField } from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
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

/**
 * Form defaults for a content type: the schema's defaults, overlaid with the
 * entry's existing values. Internal `__` keys ride along so a save can merge
 * over them and never lose preserved legacy values.
 */
function defaultsFor(schema: Schema, data: ContentValues = {}): ContentValues {
  return { ...buildContentDefaults(schema), ...data };
}

/** Resolver built from the schema of the entry being edited. */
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

export function ContentEntryEditor({
  entry,
  onClose,
}: {
  entry: Entry;
  onClose: () => void;
}) {
  const { schemas, entries, setEntries, config, notify, roleDefinition } =
    useWorkspace();
  const [current, setCurrent] = useState(entry);
  const [editorLocale, setEditorLocale] = useState(entry.locale);
  const [dialog, setDialog] = useState("");
  const [mediaField, setMediaField] = useState("");
  const [version, setVersion] = useState(3);
  const [snapshots, setSnapshots] = useState<
    Record<string, ContentValues[]>
  >({});
  const [more, setMore] = useState(false);
  const now = useNow();

  const editorSchema =
    schemas.find((item) => item.id === current.type) ?? schemas[0];
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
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
  const isNew = !entries.some((item) => item.id === current.id);

  const entryResolver = useMemo<Resolver<EntryFormValues>>(
    () => createEntryResolver(editorSchema),
    [editorSchema],
  );

  const form = useForm<EntryFormValues>({
    resolver: entryResolver,
    defaultValues: defaultsFor(editorSchema, entry.data),
    mode: "onSubmit",
  });
  const values = useWatch({ control: form.control }) as ContentValues;

  const missing = editorSchema.fields
    .filter((field) => field.required && isEmptyContentValue(values[field.key]))
    .map((field) => field.name);

  async function save(nextStatus: EntryStatus = "Draft") {
    const valid = await form.trigger();
    if (!valid) return false;
    const nextValues = form.getValues() as ContentValues;
    const slugKey = editorSchema.fields.find((field) => field.type === "UID")?.key;
    const slug = slugKey ? formatContentValue(nextValues[slugKey]) : "";
    const translation = slug
      ? entries.find(
          (item) =>
            item.type === current.type &&
            item.locale === editorLocale &&
            slugKey !== undefined &&
            formatContentValue(item.data[slugKey]) === slug,
        )
      : undefined;
    const id =
      editorLocale === current.locale ? current.id : (translation?.id ?? createId());
    const data: ContentValues = { ...current.data, ...nextValues };
    const next: Entry = {
      ...current,
      id,
      data,
      title: deriveEntryTitle(editorSchema, data, current.title),
      status: nextStatus,
      locale: editorLocale,
      updatedAt: new Date().toISOString(),
    };
    setSnapshots((existing) => ({
      ...existing,
      [current.id]: [...(existing[current.id] || [current.data]), { ...nextValues }],
    }));
    await setEntries((existing) =>
      existing.some((item) => item.id === next.id)
        ? existing.map((item) => (item.id === next.id ? next : item))
        : [next, ...existing],
    );
    setCurrent(next);
    notify(
      `${nextStatus === "Published" ? "Published" : nextStatus === "In Review" ? "Submitted for review" : `${nextStatus === "Scheduled" ? "Scheduled" : "Draft"} saved`} locally · ${next.title}`,
    );
    return true;
  }

  function changeLocale(next: string) {
    setEditorLocale(next);
    const translation = entries.find(
      (item) =>
        item.type === current.type &&
        item.locale === next &&
        item.id !== current.id,
    );
    const data =
      next === current.locale ? current.data : (translation?.data ?? {});
    form.reset(defaultsFor(editorSchema, data));
  }

  const activeSnapshots = snapshots[current.id] || [current.data];

  return (
    <>
      <PageHeader
        title={current.title}
        eyebrow={`Content Manager / ${editorSchema.name} / ${
          isNew ? "New entry" : "Edit entry"
        }`}
        description={`Generated from ${editorSchema.name} · ${editorSchema.fields.length} fields · Schema v${editorSchema.version}`}
      >
        <Button
          variant="app"
          size="app"
          onClick={() => {
            onClose();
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
        <Button variant="app" size="app" onClick={() => save("Draft")}>
          Save draft
        </Button>
        <Button
          variant="brand"
          size="app"
          onClick={async () => {
            if (await form.trigger()) {
              setDialog(canPublish ? "Publish content" : "Submit for review");
            }
          }}
        >
          <Icon name="check" size={16} />
          {canPublish ? "Publish" : "Submit for review"}
        </Button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <StatusBadge status={current.status} />
          <span className="text-xs text-subtle">
            Last saved {formatRelativeTime(current.updatedAt, now)}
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
            <strong className="font-medium text-ink">{editorSchema.name}</strong>{" "}
            schema
            <span className="ms-auto">{editorSchema.fields.length} fields</span>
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
                <span>{userName(current.authorId)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-subtle">Created</span>
                <span>{formatDate(current.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-subtle">Schema version</span>
                <span>v{editorSchema.version}</span>
              </div>
            </div>
          </div>

          <div className="rounded-[10px] border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold">Translations</h3>
            <div className="mt-4 space-y-3">
              {editorLocales.map((item) => {
                const translation = entries.find(
                  (candidate) =>
                    candidate.type === current.type &&
                    candidate.locale === item.code,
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
                          ? current.status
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

      {dialog === "Select media" && (
        <Modal title="Select media" open wide onOpenChange={() => setDialog("")}>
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
              <div key={index} className="rounded-lg border border-line p-4">
                <div className="flex justify-between">
                  <strong className="text-sm">Version {index + 1}</strong>
                  <StatusBadge
                    status={
                      index === activeSnapshots.length - 1 ? "Draft" : "Published"
                    }
                  />
                </div>
                <p className="mt-2 text-xs text-subtle">
                  {userName(current.authorId)} ·{" "}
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
              <div key={field.key} className="border-t border-line py-3">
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
            setCurrent({ ...current, status: "Draft" });
            notify(
              `Version ${version + 1} restored as a new draft. Save to retain it.`,
            );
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
