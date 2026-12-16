"use client";

import { useState } from "react";
import { Avatar } from "@/components/shared/avatar";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Icon } from "@/components/shared/icon";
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
import { useWorkspace } from "@/features/workspace/workspace-provider";
import { createId } from "@/lib/content/values";
import { formatRelativeTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import type { Entry } from "@/types/content";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 5;

const STATUS_OPTIONS = [
  "All statuses",
  "Published",
  "Draft",
  "In Review",
  "Scheduled",
  "Archived",
];

export function ContentEntryList({
  onCreate,
  onOpen,
}: {
  onCreate: (entry: Entry) => void;
  onOpen: (entry: Entry) => void;
}) {
  const { schemas, entries, setEntryStatus, config, notify, role, can } =
    useWorkspace();
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [author, setAuthor] = useState("All authors");
  const [locale, setLocale] = useState("All locales");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState("");
  const now = useNow();

  const contentTypes = schemas.filter((item) => item.kind !== "Component");
  const schema =
    contentTypes.find((item) => item.id === type) || contentTypes[0];
  const userName = (userId: string) =>
    config.users.find((user) => user.id === userId)?.name ?? "Unknown user";
  const localeLabel = (code: string) =>
    config.locales.find((item) => item.code === code)?.label ?? code;
  const enabledLocales = config.locales.filter((item) => item.enabled);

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

  if (!schema) {
    return (
      <>
        <PageHeader
          title="Content Manager"
          eyebrow="Content"
          description="Your content, organized. Create, edit, and publish in one place."
        />
        <Panel>
          <EmptyState
            title="No content types yet"
            description="Create a content type in Content Types, then add entries here."
          />
        </Panel>
      </>
    );
  }

  /** Builds a new entry for the active content type and hands it to the editor. */
  function create() {
    if (!schema) return;
    const timestamp = new Date().toISOString();
    onCreate({
      id: createId(),
      type: schema.id,
      title: `Untitled ${schema.name.replace(/s$/, "")}`,
      status: "Draft",
      authorId:
        config.users.find((user) => user.roleId === role)?.id ??
        config.users[0]?.id ??
        "",
      locale:
        config.settings.defaultLocale || enabledLocales[0]?.code || "en",
      createdAt: timestamp,
      updatedAt: timestamp,
      data: {},
      version: 0,
      translationGroupId: "",
      hasUnpublishedChanges: false,
    });
  }

  return (
    <>
      <PageHeader
        title="Content Manager"
        eyebrow="Content"
        description="Your content, organized. Create, edit, and publish in one place."
      >
        <Button
          variant="brand"
          size="app"
          disabled={!can("content", "create")}
          onClick={create}
        >
          <Icon name="plus" size={16} />
          Create entry
        </Button>
      </PageHeader>

      <div className="grid gap-5 xl:grid-cols-[200px_1fr]">
        <aside className="h-fit rounded-[10px] border border-line bg-surface p-3">
          <p className="px-3 py-3 text-xs font-semibold tracking-widest text-subtle uppercase">
            Content types
          </p>
          {contentTypes.map((item) => (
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
              {STATUS_OPTIONS.map((option) => (
                <option key={option}>{option}</option>
              ))}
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
                disabled={!can("content", "update")}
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
                      onClick={() => onOpen(entry)}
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
                      onClick={() => onOpen(entry)}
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
              <Button variant="brand" size="app" onClick={create}>
                <Icon name="plus" size={16} />
                Create entry
              </Button>
            </EmptyState>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-line p-4 text-xs text-subtle">
            <span>
              Showing {filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
              {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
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

      {dialog === "Archive selected entries" && (
        <ConfirmDialog
          title="Archive selected entries"
          open
          onOpenChange={() => setDialog("")}
          description={`Archive ${selected.length} selected entries? They will remain available in the Archived filter.`}
          confirmLabel="Archive selected"
          danger
          onSubmit={() => {
            void (async () => {
              for (const id of selected) {
                try {
                  await setEntryStatus(id, "archive");
                } catch {
                  // The store already reported the failure.
                }
              }
              setSelected([]);
              notify("Selected entries archived");
            })();
          }}
        />
      )}
    </>
  );
}
