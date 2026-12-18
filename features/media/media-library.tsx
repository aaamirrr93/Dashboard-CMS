"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AssetArt } from "@/features/media/asset-art";
import { EmptyState } from "@/components/shared/empty-state";
import {
  FormField,
  TextAreaField,
  TextField,
  fieldClass,
} from "@/components/shared/form-field";
import { Icon } from "@/components/shared/icon";
import { Modal } from "@/components/shared/modal";
import { PageHeader } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { buildFormSchema, buildFormDefaults } from "@/schemas/forms";
import { formatBytes, formatDate } from "@/lib/format";
import type { MediaRecord } from "@/lib/content/repository";
import type { Asset } from "@/types/workspace";
import { cn } from "@/lib/utils";

const metadataFields = [
  { name: "alt", label: "Alternative text" },
  { name: "caption", label: "Caption" },
  { name: "description", label: "Description" },
];

const metadataSchema = buildFormSchema(metadataFields);

function MediaBody({
  picker,
  onSelect,
  withHeader = false,
}: {
  picker: boolean;
  onSelect?: (asset: Asset) => void;
  withHeader?: boolean;
}) {
  const { notify, can, assets, uploadMedia, updateMedia, deleteMedia } =
    useWorkspace();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All files");
  const [folder, setFolder] = useState("All media");
  const [grid, setGrid] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<Asset | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = assets.filter(
    (asset) =>
      asset.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "All files" || filter === asset.type) &&
      (folder !== "Documents" || asset.type === "Document"),
  );

  const form = useForm<Record<string, string>>({
    resolver: zodResolver(metadataSchema),
    defaultValues: buildFormDefaults(metadataFields),
  });

  function openDetail(asset: Asset) {
    const record = asset as MediaRecord;
    setDetail(asset);
    setConfirm(false);
    setDeleteError("");
    form.reset({
      alt: asset.alt,
      caption: record.caption ?? "",
      description: record.description ?? "",
    });
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    try {
      for (const file of files) {
        await uploadMedia({ file });
      }
      notify(
        files.length === 1
          ? `${files[0].name} uploaded`
          : `${files.length} files uploaded`,
      );
    } catch {
      // The workspace store already reports the error through a toast.
    }
  }

  return (
    <>
      {withHeader && (
        <PageHeader
          title="Media Library"
          eyebrow="Content"
          description="A home for every asset. Upload once, use it everywhere."
        >
          <Button
            variant="app"
            size="app"
            onClick={() =>
              notify("New folder selected. Upload files to populate it.")
            }
          >
            <Icon name="folder" size={16} />
            New folder
          </Button>
          <Button
            variant="brand"
            size="app"
            disabled={!can("media", "create")}
            onClick={() => inputRef.current?.click()}
          >
            <Icon name="upload" size={16} />
            Upload files
          </Button>
        </PageHeader>
      )}
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          event.target.value = "";
          void handleFiles(files);
        }}
      />

      <div className={picker ? "" : "grid gap-5 xl:grid-cols-[190px_1fr]"}>
        {!picker && (
          <aside className="h-fit rounded-[10px] border border-line bg-surface p-3">
            <p className="px-3 py-3 text-xs font-semibold tracking-wider text-subtle uppercase">
              Folders
            </p>
            {[
              "All media",
              "Brand assets",
              "Content images",
              "Documents",
              ...(folder === "New folder" ? ["New folder"] : []),
            ].map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setFolder(name)}
                className={cn(
                  "flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-start text-sm",
                  folder === name
                    ? "bg-brand-soft text-brand"
                    : "text-subtle",
                )}
              >
                <Icon name={name === "All media" ? "grid" : "folder"} size={17} />
                {name}
              </button>
            ))}
            <div className="mt-8 border-t border-line p-3">
              <p className="text-xs text-subtle">Storage used</p>
              <p className="mt-2 text-sm font-semibold">
                2.4 GB{" "}
                <span className="font-normal text-subtle">of 10 GB</span>
              </p>
              <div className="mt-3 h-1.5 rounded bg-line">
                <div className="h-full w-1/4 rounded bg-violet-500" />
              </div>
            </div>
          </aside>
        )}

        <section className="min-w-0">
          <div className="mb-5 flex flex-wrap gap-3">
            <div className="min-w-40 flex-1">
              <SearchField
                placeholder="Search files..."
                value={search}
                onChange={setSearch}
              />
            </div>
            <select
              aria-label="File type"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className={cn(fieldClass, "!w-auto")}
            >
              {["All files", "Image", "Document"].map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
            <div className="flex rounded-lg border border-line bg-surface">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={grid}
                onClick={() => setGrid(true)}
                className={cn(
                  "inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink",
                  grid && "!text-brand",
                )}
              >
                <Icon name="grid" size={17} />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={!grid}
                onClick={() => setGrid(false)}
                className={cn(
                  "inline-flex size-11 shrink-0 items-center justify-center rounded-[7px] text-subtle hover:bg-elevated hover:text-ink",
                  !grid && "!text-brand",
                )}
              >
                <Icon name="list" size={18} />
              </button>
            </div>
            {picker && (
              <Button
                variant="app"
                size="app"
                onClick={() => inputRef.current?.click()}
              >
                <Icon name="upload" size={16} />
                Upload
              </Button>
            )}
          </div>

          <div className="mb-4 flex items-center justify-between text-xs text-subtle">
            <span>
              {folder} <span className="mx-2">/</span> {filtered.length} assets
            </span>
            {selected.length > 0 && <span>{selected.length} selected</span>}
          </div>

          <div
            className={
              grid
                ? "grid grid-cols-2 gap-4 md:grid-cols-3"
                : "space-y-3"
            }
          >
            {filtered.map((asset) => (
              <div
                key={asset.id}
                className={cn(
                  "overflow-hidden rounded-[10px] border border-line bg-surface",
                  selected.includes(asset.id) &&
                    "!border-violet-500 ring-1 ring-violet-500",
                  !grid && "flex items-center",
                )}
              >
                <button
                  type="button"
                  className={cn(
                    "relative block overflow-hidden bg-slate-100",
                    grid ? "h-36 w-full md:h-40" : "h-20 w-32 shrink-0",
                  )}
                  onClick={() => {
                    if (picker) setSelected([asset.id]);
                    else openDetail(asset);
                  }}
                  aria-label={`View ${asset.name}`}
                >
                  <AssetArt asset={asset} />
                  {selected.includes(asset.id) && (
                    <span className="absolute end-2 top-2 rounded bg-violet-600 p-1 text-white">
                      <Icon name="check" size={15} />
                    </span>
                  )}
                </button>
                <div className="flex min-w-0 flex-1 items-center gap-2 p-3">
                  <input
                    aria-label={`Select ${asset.name}`}
                    type="checkbox"
                    className="size-4 shrink-0 accent-violet-600"
                    checked={selected.includes(asset.id)}
                    onChange={(event) =>
                      setSelected((current) =>
                        event.target.checked
                          ? picker
                            ? [asset.id]
                            : [...current, asset.id]
                          : current.filter((id) => id !== asset.id),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      picker ? setSelected([asset.id]) : openDetail(asset)
                    }
                    className="min-w-0 flex-1 text-start"
                  >
                    <span className="block truncate text-sm font-medium">
                      {asset.name}
                    </span>
                    <span className="mt-1 block text-xs text-subtle">
                      {asset.type} · {formatBytes(asset.sizeBytes)}
                    </span>
                  </button>
                  {!picker && (
                    <button
                      type="button"
                      className="min-h-11"
                      aria-label={`Edit ${asset.name}`}
                      onClick={() => openDetail(asset)}
                    >
                      <Icon name="more" size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {filtered.length === 0 && <EmptyState title="No matching assets" />}

          {picker && (
            <div className="mt-5 flex justify-end border-t border-line pt-5">
              <Button
                variant="brand"
                size="app"
                disabled={!selected.length}
                onClick={() => {
                  const asset = assets.find((item) => item.id === selected[0]);
                  if (asset) onSelect?.(asset);
                }}
              >
                Use selected asset
              </Button>
            </div>
          )}
        </section>
      </div>

      <Modal
        title="Asset details"
        open={!!detail}
        onOpenChange={(open) => !open && setDetail(null)}
      >
        {detail && (
          <>
            <div className="mb-5 h-56 overflow-hidden rounded-lg">
              <AssetArt asset={detail} />
            </div>
            <form
              className="space-y-4"
              onSubmit={form.handleSubmit(async (values) => {
                try {
                  await updateMedia(detail.id, {
                    alt: values.alt ?? "",
                    caption: values.caption ? values.caption : null,
                    description: values.description
                      ? values.description
                      : null,
                  });
                  notify("Media metadata updated");
                  setDetail(null);
                } catch {
                  // The workspace store already reports the error through a toast.
                }
              })}
            >
              <h3 className="font-semibold">{detail.name}</h3>
              <p className="text-xs text-subtle">
                {detail.type} · {formatBytes(detail.sizeBytes)} ·{" "}
                {detail.mimeType} · Uploaded {formatDate(detail.createdAt)}
              </p>
              <FormField
                label="Alternative text"
                htmlFor="media-alt"
                error={form.formState.errors.alt?.message}
              >
                <TextField id="media-alt" {...form.register("alt")} />
              </FormField>
              <FormField label="Caption" htmlFor="media-caption">
                <TextField id="media-caption" {...form.register("caption")} />
              </FormField>
              <FormField label="Description" htmlFor="media-description">
                <TextAreaField
                  id="media-description"
                  {...form.register("description")}
                />
              </FormField>
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                Usage: linked to 2 content versions. Referenced files cannot
                safely be deleted.
              </div>
              <div className="flex justify-between gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="app"
                  onClick={async () => {
                    try {
                      await deleteMedia(detail.id);
                      notify(`${detail.name} deleted`);
                      setDetail(null);
                    } catch (error) {
                      setDeleteError(
                        error instanceof Error && error.message
                          ? error.message
                          : "Deletion blocked: this asset is referenced by retained content versions.",
                      );
                      setConfirm(true);
                    }
                  }}
                >
                  Delete asset
                </Button>
                <Button type="submit" variant="brand" size="app">
                  Save metadata
                </Button>
              </div>
            </form>
            {confirm && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"
              >
                {deleteError ||
                  "Deletion blocked: this asset is referenced by retained content versions."}
                <button
                  type="button"
                  className="mt-2 block min-h-9 font-medium underline"
                  onClick={() => setConfirm(false)}
                >
                  Understood
                </button>
              </div>
            )}
          </>
        )}
      </Modal>
    </>
  );
}

export function MediaPicker({ onSelect }: { onSelect: (asset: Asset) => void }) {
  return <MediaBody picker onSelect={onSelect} />;
}

export function MediaLibraryView() {
  return <MediaBody picker={false} withHeader />;
}
