"use client";

import { useEffect, useMemo, useState } from "react";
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
import { ApiError } from "@/lib/api/client";
import {
  getEntryRevision,
  listEntryRevisions,
  type EntryRevisionDetail,
} from "@/lib/api/entry-revisions";
import type { EntryAction } from "@/lib/content/repository";
import {
  formatContentValue,
  isEmptyContentValue,
  isInternalKey,
} from "@/lib/content/values";
import { deriveEntryTitle } from "@/lib/content/title";
import { hasPermission } from "@/lib/permissions";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { ContentValues, Entry, Schema } from "@/types/content";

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

const statusConfirm: Record<
  string,
  { action: EntryAction; label: string; success: string }
> = {
  "Publish content": { action: "publish", label: "Publish", success: "Published" },
  "Submit for review": {
    action: "submit",
    label: "Submit for review",
    success: "Submitted for review",
  },
  "Schedule publication": {
    action: "schedule",
    label: "Schedule",
    success: "Scheduled",
  },
  Unpublish: { action: "unpublish", label: "Unpublish", success: "Unpublished" },
  "Archive entry": { action: "archive", label: "Archive", success: "Archived" },
};

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return `${error.code}: ${error.report}`;
  return error instanceof Error && error.message
    ? error.message
    : "The entry could not be saved.";
}

export function ContentEntryEditor({
  entry,
  onClose,
}: {
  entry: Entry;
  onClose: () => void;
}) {
  const {
    mode,
    schemas,
    entries,
    config,
    notify,
    roleDefinition,
    createEntry,
    updateEntry,
    setEntryStatus,
    listTranslations,
    createTranslation,
    reloadEntry,
  } = useWorkspace();
  const http = mode === "http";
  const [current, setCurrent] = useState(entry);
  const [editorLocale, setEditorLocale] = useState(entry.locale);
  const [translations, setTranslations] = useState<Entry[]>([entry]);
  const [conflict, setConflict] = useState(false);
  const [formError, setFormError] = useState("");
  const [dialog, setDialog] = useState("");
  const [mediaField, setMediaField] = useState("");
  const [version, setVersion] = useState(0);
  const [snapshots, setSnapshots] = useState<
    Record<string, ContentValues[]>
  >({});
  const [revisions, setRevisions] = useState<EntryRevisionDetail[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [more, setMore] = useState(false);
  const now = useNow();

  const editorSchema =
    schemas.find((item) => item.id === current.type) ??
    schemas.find((item) => item.kind !== "Component") ??
    schemas[0];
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
  const canUpdate = hasPermission(roleDefinition, "content", "update");
  const canCreate = hasPermission(roleDefinition, "content", "create");
  const isNew = !entries.some((item) => item.id === current.id);
  const canEdit = isNew ? canCreate : canUpdate;
  const moreActions = [
    ...(canUpdate ? ["Submit for review"] : []),
    ...(canPublish ? ["Schedule publication", "Unpublish"] : []),
    ...(canUpdate ? ["Archive entry"] : []),
  ];

  useEffect(() => {
    if (!current.id || isNew) return;
    let active = true;
    void listTranslations(current.id)
      .then((rows) => {
        if (active) setTranslations(rows);
      })
      .catch(() => {
        // The editor still works for the current entry.
      });
    return () => {
      active = false;
    };
  }, [current.id, isNew, listTranslations]);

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

  /** Shows backend field errors on the matching form controls. */
  function handleError(error: unknown) {
    if (error instanceof ApiError) {
      if (error.code === "CONCURRENT_MODIFICATION") {
        setConflict(true);
        return;
      }
      if (error.code === "ENTRY_VALIDATION_FAILED") {
        let matched = false;
        for (const field of error.fields) {
          const key = field.path.replace(/^data\./, "").split(".")[0];
          if (editorSchema.fields.some((item) => item.key === key)) {
            form.setError(key, { type: "server", message: field.message });
            matched = true;
          }
        }
        setFormError(matched ? error.message : error.report);
        return;
      }
      setFormError(`${error.code}: ${error.report}`);
      return;
    }
    setFormError(messageFor(error));
  }

  async function refreshTranslations(id: string) {
    try {
      setTranslations(await listTranslations(id));
    } catch {
      // Keep the list that is already shown.
    }
  }

  /**
   * Writes the form through the per-resource methods. A new entry is created;
   * a different locale updates its translation, or creates one in the same
   * translation group.
   */
  async function persistDraft(): Promise<Entry | null> {
    const valid = await form.trigger();
    if (!valid) return null;
    setFormError("");
    const nextValues = form.getValues() as ContentValues;
    const slugKey = editorSchema.fields.find((field) => field.type === "UID")?.key;
    const slug = slugKey ? formatContentValue(nextValues[slugKey]).trim() : "";
    const data: ContentValues = { ...current.data, ...nextValues };
    const title = deriveEntryTitle(editorSchema, data, current.title);
    try {
      let saved: Entry;
      if (isNew) {
        saved = await createEntry({
          type: editorSchema.id,
          locale: editorLocale,
          data,
          title,
          ...(slug ? { slug } : {}),
        });
      } else {
        const translation = translations.find(
          (item) => item.locale === editorLocale && item.id !== current.id,
        );
        if (translation) {
          saved = await updateEntry(translation.id, {
            version: translation.version,
            data,
            title,
          });
        } else if (editorLocale !== current.locale) {
          saved = await createTranslation(current.id, {
            locale: editorLocale,
            data,
            title,
            ...(slug ? { slug } : {}),
          });
        } else {
          saved = await updateEntry(current.id, {
            version: current.version,
            data,
            title,
          });
        }
      }
      setSnapshots((existing) => ({
        ...existing,
        [current.id]: [
          ...(existing[current.id] || [current.data]),
          { ...nextValues },
        ],
      }));
      if (http) setRevisions(null);
      setCurrent(saved);
      await refreshTranslations(saved.id);
      return saved;
    } catch (error) {
      handleError(error);
      return null;
    }
  }

  async function saveDraft() {
    const saved = await persistDraft();
    if (saved) notify(`Draft saved · ${saved.title}`);
  }

  async function applyStatus(
    action: EntryAction,
    options?: { scheduledAt?: string },
  ) {
    const saved = await persistDraft();
    if (!saved) return;
    try {
      const updated = await setEntryStatus(saved.id, action, options);
      setCurrent(updated);
      await refreshTranslations(updated.id);
      notify(
        `${statusConfirm[dialog]?.success ?? updated.status} · ${updated.title}`,
      );
    } catch (error) {
      handleError(error);
    }
  }

  async function reload() {
    try {
      const fresh = await reloadEntry(current.id);
      setCurrent(fresh);
      form.reset(defaultsFor(editorSchema, fresh.data));
      setConflict(false);
      setFormError("");
      notify("Reloaded the latest entry version");
    } catch (error) {
      handleError(error);
    }
  }

  function changeLocale(next: string) {
    setEditorLocale(next);
    const translation = translations.find((item) => item.locale === next);
    const data =
      next === current.locale ? current.data : (translation?.data ?? {});
    form.reset(defaultsFor(editorSchema, data));
  }

  const activeSnapshots = snapshots[current.id] || [current.data];
  const localHistory = activeSnapshots.map((data, index) => ({
    version: index + 1,
    status: (index === activeSnapshots.length - 1
      ? "Draft"
      : "Published") as Entry["status"],
    createdBy: current.authorId,
    createdAt: current.updatedAt,
    data,
  }));
  const history: EntryRevisionDetail[] =
    http && !isNew
      ? (revisions ?? [])
      : localHistory.map((item) => ({
          ...item,
          schemaVersion: editorSchema.version,
        }));

  async function openHistory() {
    setDialog("Version history");
    if (!http || isNew) return;
    setRevisions(null);
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const summaries = await listEntryRevisions(current.id);
      const details = await Promise.all(
        summaries.map((item) => getEntryRevision(current.id, item.version)),
      );
      details.sort((a, b) => a.version - b.version);
      setRevisions(details);
    } catch (error) {
      setHistoryError(messageFor(error));
    } finally {
      setHistoryLoading(false);
    }
  }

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
        <Button
          variant="app"
          size="app"
          disabled={!canEdit}
          onClick={() => void saveDraft()}
        >
          Save draft
        </Button>
        <Button
          variant="brand"
          size="app"
          disabled={!canEdit}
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
            onClick={() => void openHistory()}
          >
            <Icon name="clock" size={16} />
            Version history
          </Button>
          <Button
            variant="app"
            size="icon-app"
            aria-label="More publishing actions"
            disabled={moreActions.length === 0}
            onClick={() => setMore(!more)}
          >
            <Icon name="more" size={16} />
          </Button>
          {more && (
            <div className="absolute end-0 top-12 z-10 w-52 rounded-lg border border-line bg-surface p-2 shadow-lg">
              {moreActions.map((label) => (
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

      {formError && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
        >
          {formError}
        </div>
      )}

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
                const translation = translations.find(
                  (candidate) => candidate.locale === item.code,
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
            {historyError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
              >
                {historyError}
              </div>
            )}
            {historyLoading && (
              <p className="text-sm text-subtle">Loading revisions...</p>
            )}
            {!historyLoading && history.length === 0 && !historyError && (
              <p className="text-sm text-subtle">No revisions yet.</p>
            )}
            {!historyLoading &&
              history.map((revision, index) => (
                <div key={revision.version} className="rounded-lg border border-line p-4">
                  <div className="flex justify-between">
                    <strong className="text-sm">
                      Version {revision.version}
                    </strong>
                    <StatusBadge status={revision.status} />
                  </div>
                  <p className="mt-2 text-xs text-subtle">
                    {userName(revision.createdBy)} ·{" "}
                    {formatDate(revision.createdAt)} ·{" "}
                    {index === history.length - 1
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
              Version {history[version]?.version ?? version + 1} compared with
              the current draft
            </p>
            {editorSchema.fields.map((field) => (
              <div key={field.key} className="border-t border-line py-3">
                <p className="mb-2 text-sm font-semibold">{field.name}</p>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <p className="rounded bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">
                    {formatContentValue(history[version]?.data?.[field.key]) ||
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
            const restored = history[version];
            if (!restored) return;
            form.reset(defaultsFor(editorSchema, restored.data));
            if (!http) setCurrent({ ...current, status: "Draft" });
            notify(
              `Version ${restored.version} restored as a new draft. Save to retain it.`,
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
              ? "Publish this draft now. The published snapshot is what your content API delivers."
              : dialog === "Schedule publication"
                ? "Choose when this entry should go live. The server scheduler publishes it, and the server time is shown afterwards."
                : `Confirm ${dialog.toLowerCase()} for this entry.`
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
                    help: "Must be in the future. The server confirms the stored time.",
                  },
                ]
              : undefined
          }
          onSubmit={(values) => {
            const rawSchedule =
              dialog === "Schedule publication" &&
              typeof values.scheduledAt === "string" &&
              values.scheduledAt
                ? values.scheduledAt
                : "";
            const scheduledAt = rawSchedule
              ? new Date(
                  /Z$/i.test(rawSchedule) ? rawSchedule : `${rawSchedule}Z`,
                ).toISOString()
              : undefined;
            void applyStatus(statusConfirm[dialog].action, { scheduledAt });
          }}
        />
      )}

      {conflict && (
        <Modal
          title="Newer version available"
          open
          onOpenChange={() => setConflict(false)}
        >
          <div className="space-y-5">
            <p className="text-sm leading-6 text-subtle">
              This entry changed after you opened it, so your save was not
              applied. Reload the latest version, then make your change again.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="app"
                size="app"
                onClick={() => setConflict(false)}
              >
                Keep editing
              </Button>
              <Button
                variant="brand"
                size="app"
                onClick={() => void reload()}
              >
                Reload entry
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
