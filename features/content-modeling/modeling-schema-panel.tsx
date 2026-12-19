"use client";

import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import {
  FormField,
  TextAreaField,
  TextField,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { Panel } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DynamicForm } from "@/features/content/dynamic-form";
import {
  getSchemaVersion,
  listSchemaVersions,
  type SchemaVersionDetail,
  type SchemaVersionSummary,
} from "@/lib/api/schema-versions";
import { formatDate } from "@/lib/format";
import type { FieldDef, Schema } from "@/types/content";
import type { EntryFormValues } from "@/schemas/content";
import { cn } from "@/lib/utils";

const tabs = ["Fields", "Settings", "Preview", "Version history"];

export function ModelingSchemaPanel({
  schema,
  tab,
  onTabChange,
  dirty,
  readOnly,
  entryCount,
  onAddField,
  onOpenField,
  onMove,
  onUpdate,
  notify,
  remote,
}: {
  schema: Schema;
  tab: string;
  onTabChange: (tab: string) => void;
  dirty: boolean;
  readOnly: boolean;
  entryCount: number;
  onAddField: () => void;
  onOpenField: (field: FieldDef, index: number) => void;
  onMove: (from: number, to: number) => void;
  onUpdate: (next: Schema, change?: "fields" | "metadata") => void;
  notify: (message: string) => void;
  remote: boolean;
}) {
  return (
    <>
      {dirty && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          You have schema changes. Review compatibility before publishing.
          Existing content history will be preserved.
        </div>
      )}

      <div className="mb-6 flex gap-7 border-b border-line" role="tablist">
        {tabs.map((label) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={tab === label}
            onClick={() => onTabChange(label)}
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
        <FieldsTab
          schema={schema}
          readOnly={readOnly}
          entryCount={entryCount}
          onAddField={onAddField}
          onOpenField={onOpenField}
          onMove={onMove}
          onShowPreview={() => onTabChange("Preview")}
        />
      )}

      {tab === "Preview" && (
        <PreviewTab schema={schema} notify={notify} />
      )}

      {tab === "Settings" && (
        <SettingsTab
          schema={schema}
          readOnly={readOnly}
          onUpdate={onUpdate}
          notify={notify}
        />
      )}

      {tab === "Version history" && (
        <HistoryTab
          schema={schema}
          notify={notify}
          remote={remote}
          onShowPreview={() => onTabChange("Preview")}
        />
      )}
    </>
  );
}

function FieldsTab({
  schema,
  readOnly,
  entryCount,
  onAddField,
  onOpenField,
  onMove,
  onShowPreview,
}: {
  schema: Schema;
  readOnly: boolean;
  entryCount: number;
  onAddField: () => void;
  onOpenField: (field: FieldDef, index: number) => void;
  onMove: (from: number, to: number) => void;
  onShowPreview: () => void;
}) {
  const [drag, setDrag] = useState(-1);

  return (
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
            disabled={readOnly}
            onClick={onAddField}
          >
            <Icon name="plus" size={16} />
            Add field
          </Button>
        </div>

        <div className="space-y-3">
          {schema.fields.map((item, index) => (
            <div
              key={`${item.key}-${index}`}
              draggable={!readOnly}
              onDragStart={() => setDrag(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onMove(drag, index)}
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
                onClick={() => onOpenField(item, index)}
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
              <span className="min-w-20 text-xs text-subtle">{item.type}</span>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                aria-label={`Move ${item.name} up`}
                disabled={readOnly}
                onClick={() => onMove(index, index - 1)}
              >
                <span>↑</span>
              </button>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                aria-label={`Configure ${item.name}`}
                disabled={readOnly}
                onClick={() => onOpenField(item, index)}
              >
                <Icon name="edit" size={15} />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={readOnly}
          onClick={onAddField}
          className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-violet-300 text-sm font-medium text-brand disabled:cursor-not-allowed disabled:opacity-50"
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
            Fields define what your editors see. Changes here shape the generated
            form and API response.
          </p>
          <div className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
            {[
              ["Fields", schema.fields.length],
              ["Existing entries", entryCount],
              ["Schema version", `v${schema.version}`],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between">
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
            onClick={onShowPreview}
            className="mt-3 flex min-h-9 items-center gap-2 text-sm font-medium"
          >
            Open preview
            <Icon name="arrow" size={15} />
          </button>
        </div>
      </aside>
    </div>
  );
}

function PreviewTab({
  schema,
  notify,
}: {
  schema: Schema;
  notify: (message: string) => void;
}) {
  const previewForm = useForm<EntryFormValues>({ defaultValues: {} });

  return (
    <div className="mx-auto max-w-3xl rounded-[10px] border border-line bg-surface p-6">
      <div className="mb-6 border-b border-line pb-4">
        <StatusBadge status="Draft" />
        <h2 className="mt-3 text-xl font-semibold">
          New {schema.name.replace(/s$/, "")}
        </h2>
        <p className="mt-1 text-sm text-subtle">
          Live form generated from {schema.fields.length} configured fields.
        </p>
      </div>
      <FormProvider {...previewForm}>
        <DynamicForm
          key={`${schema.api}-${schema.fields.length}`}
          fields={schema.fields}
          onMedia={() => notify("Open the Content Manager to select an asset.")}
        />
      </FormProvider>
    </div>
  );
}

function SettingsTab({
  schema,
  readOnly,
  onUpdate,
  notify,
}: {
  schema: Schema;
  readOnly: boolean;
  onUpdate: (next: Schema, change?: "fields" | "metadata") => void;
  notify: (message: string) => void;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        notify("Schema settings updated. Publish changes to save them.");
      }}
      className="max-w-3xl space-y-6 rounded-[10px] border border-line bg-surface p-6"
    >
      <FormField label="Display name" htmlFor="schema-name" required>
        <TextField
          id="schema-name"
          disabled={readOnly}
          value={schema.name}
          onChange={(event) => {
            if (event.target.value === schema.name) return;
            onUpdate({ ...schema, name: event.target.value });
          }}
        />
      </FormField>
      <FormField
        label="API identifier"
        htmlFor="schema-api"
        help="Stable identifier. Renaming requires a controlled migration."
      >
        <TextField id="schema-api" readOnly className="font-mono" value={schema.api} />
      </FormField>
      <FormField label="Description" htmlFor="schema-description">
        <TextAreaField
          id="schema-description"
          disabled={readOnly}
          value={schema.description}
          onChange={(event) => {
            if (event.target.value === schema.description) return;
            onUpdate({ ...schema, description: event.target.value });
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
            disabled={readOnly}
            className="size-4 accent-violet-600"
            defaultChecked={label !== "Require review before publishing"}
          />
        </div>
      ))}
      <Button type="submit" variant="brand" size="app" disabled={readOnly}>
        Save settings
      </Button>
    </form>
  );
}

function HistoryTab({
  schema,
  notify,
  onShowPreview,
  remote,
}: {
  schema: Schema;
  notify: (message: string) => void;
  onShowPreview: () => void;
  remote: boolean;
}) {
  const isComponent = schema.kind === "Component";
  const [versions, setVersions] = useState<SchemaVersionSummary[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [viewed, setViewed] = useState<SchemaVersionDetail | null>(null);
  const loading = remote && !isComponent && loadedFor !== schema.id;

  useEffect(() => {
    if (!remote || isComponent) return;
    let alive = true;
    listSchemaVersions(schema.id)
      .then((rows) => {
        if (!alive) return;
        setVersions([...rows].sort((a, b) => b.version - a.version));
        setError("");
        setLoadedFor(schema.id);
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setVersions([]);
        setError(
          caught instanceof Error && caught.message
            ? caught.message
            : "Schema history could not be loaded.",
        );
        setLoadedFor(schema.id);
      });
    return () => {
      alive = false;
    };
  }, [remote, isComponent, schema.id]);

  if (!remote) {
    return (
      <div className="max-w-3xl rounded-[10px] border border-line bg-surface p-6">
        <h2 className="mb-5 font-semibold">Schema history</h2>
        {Array.from({ length: Math.min(schema.version, 3) }, (_, index) => ({
          version: schema.version - index,
          label: index === 0 ? "Current schema" : "Previous version",
        })).map((item, index) => (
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
                onShowPreview();
              }}
            >
              View schema
            </Button>
          </div>
        ))}
      </div>
    );
  }

  if (isComponent) {
    return (
      <div className="max-w-3xl rounded-[10px] border border-line bg-surface p-6">
        <h2 className="mb-5 font-semibold">Schema history</h2>
        <p className="text-sm text-subtle">
          Component schema history is not exposed by the API. The current
          definition is v{schema.version}.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="max-w-3xl rounded-[10px] border border-line bg-surface p-6">
        <h2 className="mb-5 font-semibold">Schema history</h2>
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
          >
            {error}
          </div>
        )}
        {loading && (
          <p className="text-sm text-subtle">Loading schema history...</p>
        )}
        {!loading && !error && versions.length === 0 && (
          <p className="text-sm text-subtle">No schema versions recorded yet.</p>
        )}
        {!loading &&
          versions.map((item) => (
            <div
              key={item.version}
              className="flex items-center justify-between gap-3 border-t border-line py-4"
            >
              <div>
                <p className="text-sm font-medium">
                  v{item.version} ·{" "}
                  {item.version === schema.version
                    ? "Current schema"
                    : "Previous version"}
                </p>
                <p className="mt-1 text-xs text-subtle">
                  Stored {formatDate(item.createdAt)}
                </p>
              </div>
              <Button
                variant="app"
                size="app"
                onClick={() => {
                  void getSchemaVersion(schema.id, item.version)
                    .then(setViewed)
                    .catch((caught: unknown) =>
                      setError(
                        caught instanceof Error && caught.message
                          ? caught.message
                          : "Schema snapshot could not be loaded.",
                      ),
                    );
                }}
              >
                View schema
              </Button>
            </div>
          ))}
      </div>
      <Modal
        title={viewed ? `Schema v${viewed.version}` : "Schema snapshot"}
        open={!!viewed}
        onOpenChange={(open) => {
          if (!open) setViewed(null);
        }}
      >
        {viewed && (
          <div className="space-y-4">
            <p className="text-xs text-subtle">
              Stored {formatDate(viewed.createdAt)}
              {viewed.snapshot.name
                ? ` · ${viewed.snapshot.name}`
                : ""}
            </p>
            {Array.isArray(viewed.snapshot.fields) ? (
              <div className="space-y-2">
                {viewed.snapshot.fields.map((field, index) => (
                  <div
                    key={index}
                    className="flex justify-between rounded-lg border border-line p-3 text-sm"
                  >
                    <span>{field.name || field.key || "Field"}</span>
                    <span className="text-xs text-subtle">
                      {field.type || "Text"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <pre className="overflow-auto rounded-lg bg-canvas p-4 text-xs">
                {JSON.stringify(viewed.snapshot, null, 2)}
              </pre>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
