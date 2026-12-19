"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  FormField,
  SelectField,
  TextField,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { ApiError } from "@/lib/api/client";
import { createBlockId } from "@/lib/content/values";
import { componentSchemas } from "@/lib/seed-data";
import { buildFormDefaults, buildFormSchema } from "@/schemas/forms";
import type { BlockInstance, ContentValues } from "@/types/content";

const settingsFields = [
  {
    name: "slug",
    label: "Page slug",
    required: true,
    defaultValue: "/about",
    help: "URL-friendly path used by your frontend.",
  },
  {
    name: "locale",
    label: "Locale",
    type: "select" as const,
    options: ["English", "Persian"],
    defaultValue: "English",
  },
];

/**
 * Starting composition. Ids are fixed so the prerendered markup is
 * deterministic; blocks added or duplicated at runtime get generated ids.
 */
const initialBlocks: BlockInstance[] = [
  "sections-hero",
  "sections-rich-text",
  "sections-cta",
].map((component, index) => ({
  id: `block-initial-${index + 1}`,
  component,
  fields: { heading: "" },
}));

const settingsSchema = buildFormSchema(settingsFields);

export function PageBuilderView() {
  const { mode, schemas, entries, setEntries, notify, createEntry, updateEntry } =
    useWorkspace();
  const http = mode === "http";
  const components = http
    ? schemas.filter((item) => item.kind === "Component")
    : componentSchemas;
  const pagesSchema = http
    ? (schemas.find(
        (item) => item.kind !== "Component" && item.api === "pages",
      ) ??
      schemas.find(
        (item) =>
          item.kind !== "Component" &&
          item.fields.some((field) => field.type === "Dynamic Zone"),
      ))
    : undefined;
  const dzField = pagesSchema?.fields.find(
    (field) => field.type === "Dynamic Zone",
  );
  const blockComponents = http
    ? dzField?.components?.length
      ? components.filter((component) =>
          dzField.components?.includes(component.id),
        )
      : components
    : componentSchemas.filter((item) => item.api.startsWith("sections"));
  const defaultBlocks: BlockInstance[] = http
    ? blockComponents.slice(0, 3).map((component, index) => ({
        id: `block-initial-${index + 1}`,
        component: component.id,
        fields: { heading: "" },
      }))
    : initialBlocks;
  const componentName = (id: string) =>
    components.find((component) => component.id === id)?.name ?? id;

  const [customBlocks, setCustomBlocks] = useState<BlockInstance[] | null>(
    null,
  );
  const blocks = customBlocks ?? defaultBlocks;
  const [pageName, setPageName] = useState("About us");
  const [preview, setPreview] = useState(false);
  const [dialog, setDialog] = useState("");
  const [selectedId, setSelectedId] = useState(0);
  const [drag, setDrag] = useState(-1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [forceNew, setForceNew] = useState(false);

  function updateBlocks(
    updater:
      | BlockInstance[]
      | ((current: BlockInstance[]) => BlockInstance[]),
  ) {
    setCustomBlocks((current) => {
      const base = current ?? defaultBlocks;
      return typeof updater === "function" ? updater(base) : updater;
    });
  }

  const form = useForm<Record<string, string>>({
    resolver: zodResolver(settingsSchema),
    defaultValues: buildFormDefaults(settingsFields),
  });

  function reorder(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= blocks.length) return;
    const copy = [...blocks];
    [copy[index], copy[to]] = [copy[to], copy[index]];
    updateBlocks(copy);
  }

  async function savePage() {
    if (!pagesSchema) {
      setError(
        "No Pages content type with a Dynamic Zone field is available. Create one in Content Modeling before saving from the Page Builder.",
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      const existing = forceNew
        ? undefined
        : entries.find((item) => item.type === pagesSchema.id);
      const data: ContentValues = { ...(existing?.data ?? {}) };
      const titleField =
        pagesSchema.titleField &&
        pagesSchema.fields.some((field) => field.key === pagesSchema.titleField)
          ? pagesSchema.titleField
          : (pagesSchema.fields.find((field) => field.key === "page_name")
              ?.key ??
            pagesSchema.fields[0]?.key ??
            "page_name");
      data[titleField] = pageName;
      if (dzField) data[dzField.key] = blocks;
      const uidField = pagesSchema.fields.find(
        (field) => field.type === "UID",
      );
      const rawSlug = String(form.getValues("slug") ?? pageName);
      const slugValue =
        rawSlug
          .trim()
          .replace(/^\/+|\/+$/g, "")
          .replace(/[^A-Za-z0-9_-]+/g, "-") || "page";
      if (uidField) data[uidField.key] = slugValue;
      if (existing) {
        await updateEntry(existing.id, {
          version: existing.version,
          data,
          title: pageName,
        });
      } else {
        await createEntry({
          type: pagesSchema.id,
          locale: "en",
          data,
          title: pageName,
          slug: slugValue,
        });
      }
      setForceNew(false);
      notify("Page draft saved");
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? `${caught.code}: ${caught.report}`
          : caught instanceof Error
            ? caught.message
            : "The page could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Page Builder"
        description="Compose structured pages with reusable components and Dynamic Zones."
        eyebrow="Content"
      >
        <Button
          variant="app"
          size="app"
          onClick={() => setPreview(!preview)}
        >
          <Icon name="eye" size={16} />
          {preview ? "Edit blocks" : "Preview structure"}
        </Button>
        <Button
          variant="app"
          size="app"
          disabled={saving}
          onClick={() => {
            if (http) {
              void savePage();
              return;
            }
            const entry = entries.find((item) => item.type === "pages");
            if (entry) {
              setEntries((current) =>
                current.map((item) =>
                  item.id === entry.id
                    ? {
                        ...item,
                        data: {
                          ...item.data,
                          page_name: pageName,
                          sections: blocks,
                        },
                        status: "Draft",
                        updatedAt: new Date().toISOString(),
                      }
                    : item,
                ),
              );
            }
            notify("Page draft saved locally using the content entry model");
          }}
        >
          {saving ? "Saving..." : "Save draft"}
        </Button>
        <Button
          variant="brand"
          size="app"
          onClick={() => {
            setSelectedId(0);
            setDialog("Create page");
          }}
        >
          <Icon name="plus" size={16} />
          Create page
        </Button>
      </PageHeader>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
        >
          {error}
        </div>
      )}

      <div className="mb-5 flex items-center gap-3 rounded-lg border border-violet-200 bg-brand-soft p-4 text-sm text-brand dark:border-violet-500/30">
        <Icon name="layers" size={19} />
        Structured content, not a visual website canvas. Your frontend controls
        how these blocks render.
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <Panel className="p-6">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="mb-2 text-xs text-subtle">Pages / Edit page</p>
              <input
                aria-label="Page name"
                className="w-full bg-transparent text-2xl font-semibold"
                value={pageName}
                onChange={(event) => setPageName(event.target.value)}
              />
            </div>
            <StatusBadge status="Draft" />
          </div>

          <div className="mb-5 flex gap-4 border-b border-line pb-4 text-xs text-subtle">
            <span>
              Dynamic Zone: <code>{http ? (dzField?.key ?? "sections") : "sections"}</code>
            </span>
            <span>{blocks.length} blocks</span>
            <span>en</span>
          </div>

          {blocks.length === 0 && (
            <p className="rounded-lg border border-dashed border-line p-5 text-sm text-subtle">
              No blocks yet. Add a block from the library.
            </p>
          )}

          <div className="space-y-4">
            {blocks.map((block, index) => (
              <div
                key={block.id}
                draggable
                onDragStart={() => setDrag(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => reorder(index, drag - index)}
                className="rounded-lg border border-line"
              >
                <div className="flex flex-wrap items-center gap-3 bg-canvas px-4 py-2.5">
                  <Icon name="grip" size={17} className="text-subtle" />
                  <span className="rounded bg-brand-soft p-1.5 text-brand">
                    <Icon
                      name={
                        components.find((item) => item.id === block.component)
                          ?.icon || "layers"
                      }
                      size={16}
                    />
                  </span>
                  <span className="flex-1 text-sm font-semibold">
                    {componentName(block.component)}
                    <span className="ms-2 text-xs font-normal text-subtle">
                      #{index + 1}
                    </span>
                  </span>
                  {!preview && (
                    <>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Move ${block.component} up`}
                        onClick={() => reorder(index, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Move ${block.component} down`}
                        onClick={() => reorder(index, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Duplicate ${block.component}`}
                        onClick={() =>
                          updateBlocks((current) => [
                            ...current.slice(0, index + 1),
                            {
                              id: createBlockId(),
                              component: block.component,
                              fields: { ...block.fields },
                            },
                            ...current.slice(index + 1),
                          ])
                        }
                      >
                        <Icon name="copy" size={15} />
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink"
                        aria-label={`Remove ${block.component}`}
                        onClick={() => {
                          setSelectedId(index);
                          setDialog("Remove block");
                        }}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </>
                  )}
                </div>
                <div className="p-4">
                  {preview ? (
                    <div>
                      <p className="text-lg font-semibold">
                        {String(block.fields.heading ?? "") ||
                          `Your ${componentName(block.component).toLowerCase()} heading`}
                      </p>
                      <p className="mt-2 text-sm text-subtle">
                        Component:{" "}
                        {components.find((item) => item.id === block.component)
                          ?.api || block.component}{" "}
                        · version 1
                      </p>
                    </div>
                  ) : (
                    <FormField
                      label="Heading"
                      htmlFor={`block-heading-${index}`}
                    >
                      <TextField
                        id={`block-heading-${index}`}
                        placeholder={`Enter ${componentName(block.component).toLowerCase()} heading...`}
                        value={String(block.fields.heading ?? "")}
                        onChange={(event) =>
                          updateBlocks((current) =>
                            current.map((item) =>
                              item.id === block.id
                                ? {
                                    ...item,
                                    fields: {
                                      ...item.fields,
                                      heading: event.target.value,
                                    },
                                  }
                                : item,
                            ),
                          )
                        }
                      />
                    </FormField>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Button
            variant="app"
            size="app"
            className="mt-5 w-full"
            onClick={() => setDialog("Block library")}
          >
            <Icon name="plus" size={16} />
            Add a block
          </Button>
        </Panel>

        <aside>
          <div className="rounded-[10px] border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold">Page settings</h3>
            <div className="mt-5 space-y-5">
              <FormField
                label="Page slug"
                htmlFor="page-slug"
                required
                error={form.formState.errors.slug?.message}
              >
                <TextField id="page-slug" {...form.register("slug")} />
              </FormField>
              <FormField label="Locale" htmlFor="page-locale">
                <SelectField id="page-locale" {...form.register("locale")}>
                  <option>English</option>
                  <option>Persian</option>
                </SelectField>
              </FormField>
              <div className="border-t border-line pt-4 text-xs text-subtle">
                Content type:{" "}
                {http
                  ? (pagesSchema?.name ?? "Pages (not found)")
                  : "Pages"}
                <br />
                <span className="mt-2 block">
                  {http && pagesSchema
                    ? `Schema: ${pagesSchema.api} · v${pagesSchema.version}`
                    : "Schema: pages · v1"}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-5 rounded-lg bg-brand-soft p-5 text-sm leading-6 text-brand">
            Blocks are reusable components from your content model. Add new block
            types in the Component Builder.
          </div>
        </aside>
      </div>

      <Modal
        title="Block library"
        open={dialog === "Block library"}
        onOpenChange={() => setDialog("")}
      >
        {blockComponents.length === 0 ? (
          <p className="text-sm text-subtle">
            No components are available for this Dynamic Zone.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {blockComponents.map((component) => (
              <button
                key={component.api}
                type="button"
                onClick={() => {
                  updateBlocks((current) => [
                    ...current,
                    {
                      id: createBlockId(),
                      component: component.id,
                      fields: { heading: "" },
                    },
                  ]);
                  setDialog("");
                  notify(`${component.name} added to Dynamic Zone`);
                }}
                className="rounded-lg border border-line p-4 text-start hover:border-violet-400"
              >
                <span className="text-brand">
                  <Icon name={component.icon} size={24} />
                </span>
                <p className="mt-3 text-sm font-semibold">{component.name}</p>
                <p className="mt-1 text-xs leading-5 text-subtle">
                  {component.description}
                </p>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {dialog === "Remove block" && (
        <ConfirmDialog
          title="Remove block"
          open
          onOpenChange={() => setDialog("")}
          description={`Remove “${componentName(blocks[selectedId]?.component ?? "")}” from this page? This changes the page composition; save the draft to keep the change.`}
          confirmLabel="Confirm"
          danger
          onSubmit={() => {
            updateBlocks((current) =>
              current.filter((_, index) => index !== selectedId),
            );
            notify("Block removed");
          }}
        />
      )}

      {dialog === "Create page" && (
        <ConfirmDialog
          title="Create page"
          open
          onOpenChange={() => setDialog("")}
          description={
            http
              ? "Start a new page composition. Save draft creates a Pages entry."
              : "Start a new page composition. Blocks and settings are stored in the local prototype."
          }
          confirmLabel="Create page"
          fields={[
            {
              name: "name",
              label: "Page name",
              required: true,
              placeholder: "e.g. Contact",
            },
            {
              name: "slug",
              label: "Page slug",
              required: true,
              placeholder: "/contact",
            },
          ]}
          onSubmit={(values) => {
            setPageName(values.name);
            setForceNew(true);
            updateBlocks([]);
            form.setValue("slug", values.slug);
            notify("New page composition started");
          }}
        />
      )}
    </>
  );
}
